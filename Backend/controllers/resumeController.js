/*
------------------------------------------------
File: resumeController.js
Purpose: Manages resume scoring, builder edits, and uploads.
Responsibilities: Commits resume files, initiates ATS checks and recommendations templates.
Dependencies: Resume, aiService, storageService, pdf-parse, mammoth
------------------------------------------------
*/

const fs = require('fs');
const path = require('path');
const { PDFParse } = require('pdf-parse');
const mammoth = require('mammoth');
const Resume = require('../models/Resume');
const aiService = require('../services/aiService');
const storageService = require('../services/storageService');

// Helper to extract text from PDF or DOCX files
const extractTextFromFile = async (filePath) => {
  if (!fs.existsSync(filePath)) {
    throw new Error('File not found on disk: ' + filePath);
  }
  const ext = path.extname(filePath).toLowerCase();
  const fileBuffer = fs.readFileSync(filePath);
  
  if (ext === '.pdf') {
    const parser = new PDFParse({ data: fileBuffer, verbosity: 0 });
    try {
      const data = await parser.getText();
      return data.text || data;
    } finally {
      await parser.destroy();
    }
  } else if (ext === '.docx') {
    const data = await mammoth.extractRawText({ buffer: fileBuffer });
    return data.value;
  } else {
    // Plain text fallback
    return fileBuffer.toString('utf8');
  }
};

module.exports = {
  /*
  POST /api/resume/upload
  Uploads file to Cloudinary and triggers ATS evaluation.
  */
  uploadResume: async (req, res, next) => {
    const filePath = req.file?.path;
    try {
      if (!req.file || !filePath) {
        return res.status(400).json({ success: false, message: 'No resume document supplied' });
      }

      const targetRole = String(req.body?.targetRole || '').trim().slice(0, 150);
      const jobDescription = String(req.body?.jobDescription || '').trim().slice(0, 10000);

      // Extract real text from uploaded PDF / DOCX / TXT
      let parsedText = '';
      try {
        const extracted = await extractTextFromFile(filePath);
        parsedText = typeof extracted === 'string' ? extracted : String(extracted?.text || '');
      } catch (parseErr) {
        console.error('Failed to parse uploaded document text:', parseErr);
        return res.status(400).json({
          success: false,
          message: 'Could not read this resume file. Please upload a valid text-based PDF, DOCX, or TXT file.'
        });
      }

      parsedText = parsedText.replace(/\s+/g, ' ').trim();
      if (parsedText.length < 20) {
        return res.status(400).json({
          success: false,
          message:
            'Insufficient text extracted from document (scanned image PDFs are not supported). Please upload a text-based PDF, DOCX, or TXT resume.'
        });
      }

      // Upload to Cloudinary only if configured; otherwise store clean local identifier
      const hasCloudinary =
        Boolean(process.env.CLOUDINARY_CLOUD_NAME) &&
        !String(process.env.CLOUDINARY_CLOUD_NAME).includes('placeholder');
      let fileUrl = `local://${path.basename(req.file.originalname)}`;
      if (hasCloudinary) {
        const cloudRes = await storageService.uploadFile(filePath, 'resumes');
        fileUrl = cloudRes.url;
      }

      const textInput = `${targetRole ? `Target Role: ${targetRole}\n` : ''}${parsedText}`;
      const aiFeedback = /** @type {any} */ (await aiService.analyzeResumeATS(textInput, jobDescription));

      aiFeedback.originalName = req.file.originalname;
      aiFeedback.fileSize = req.file.size;
      aiFeedback.targetRole = targetRole || undefined;
      aiFeedback.uploadDate = new Date().toISOString();

      const record = await Resume.saveResume(
        req.user.user_id,
        fileUrl,
        aiFeedback.atsScore,
        aiFeedback
      );

      return res.status(201).json({
        success: true,
        message: 'Resume analyzed successfully',
        ...aiFeedback,
        textPreview: parsedText.slice(0, 400),
        resume: record
      });
    } catch (error) {
      return next(error);
    } finally {
      if (filePath && fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch (unlinkErr) {
          console.error('Failed to clean up temp file:', unlinkErr);
        }
      }
    }
  },

  /*
  GET /api/resume/history
  Pulls previous scores logs.
  */
  getHistory: async (req, res, next) => {
    try {
      const list = await Resume.findByStudentId(req.user.user_id);
      return res.status(200).json({
        success: true,
        history: list,
        resumes: list
      });
    } catch (error) {
      return next(error);
    }
  },

  /*
  POST /api/resume/ai-rewrite
  Rewrites resume bullet-points using Gemini.
  */
  aiRewriteResume: async (req, res, next) => {
    try {
      const sectionType = req.body.sectionType || req.body.targetRole || 'Summary';
      const rawText = req.body.rawText || req.body.resumeText || '';
      if (!rawText) {
        return res.status(400).json({ success: false, message: 'Raw text content is required.' });
      }

      const rewritten = await aiService.rewriteResumeSection(sectionType, rawText);
      return res.status(200).json(rewritten);
    } catch (error) {
      return next(error);
    }
  },

  /*
  POST /api/resume/evaluate-json
  Evaluates edited resume JSON from visual builder (with optional Job Description match).
  */
  evaluateJsonResume: async (req, res, next) => {
    try {
      const resumeObj = req.body.resumeData || req.body.resumeJson;
      const jobDescription = String(req.body.jobDescription || '').trim();
      const targetRole = String(req.body.targetRole || '').trim();
      if (!resumeObj) {
        return res.status(400).json({ success: false, message: 'Resume data is required.' });
      }

      const textRepresentation = `${targetRole ? `Target Role: ${targetRole}\n` : ''}${JSON.stringify(resumeObj, null, 2)}`;
      const aiFeedback = await aiService.analyzeResumeATS(textRepresentation, jobDescription);

      return res.status(200).json({
        success: true,
        ...aiFeedback,
        aiSuggestions: aiFeedback
      });
    } catch (error) {
      return next(error);
    }
  }
};
