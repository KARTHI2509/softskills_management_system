/*
------------------------------------------------
File: aptitudeController.js
Purpose: Handles aptitude categories quizzes.
Responsibilities: Exposes timed test question banks, saves results, and resolves leaderboards.
Dependencies: Aptitude, Student
------------------------------------------------
*/

const Aptitude = require('../models/Aptitude');
const Student = require('../models/Student');
const Question = require('../models/questionModel');
const Answer = require('../models/answerModel');

const FALLBACK_QUESTIONS = [
  {
    question_id: 'apt-1',
    question_text: 'Find the next term in: 3, 5, 9, 17, 33...',
    options: ['65', '60', '55', '50'],
    correct_answer: '65'
  },
  {
    question_id: 'apt-2',
    question_text: 'A train 100m long passes a bridge in 10s at 72km/h. Bridge length is...',
    options: ['100m', '150m', '200m', '250m'],
    correct_answer: '100m'
  }
];

function normalizeOptions(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function stripCorrectAnswer(q) {
  return {
    question_id: q.question_id,
    category: q.category || 'APTITUDE',
    question_text: q.question_text,
    options: normalizeOptions(q.options)
  };
}

module.exports = {
  /*
  GET /api/aptitude/questions
  Returns list of timed aptitude questions dynamically from the database (without leaking correct_answer).
  */
  getQuestions: async (req, res, next) => {
    try {
      const category = String(req.query.category || 'APTITUDE').trim();
      const dbQuestions = await Question.getQuestionsByCategory(category.toUpperCase());
      const mcqQuestions = dbQuestions.filter((q) => normalizeOptions(q.options).length > 0);
      const questionsList = mcqQuestions.length > 0 ? mcqQuestions : FALLBACK_QUESTIONS;

      return res.status(200).json({
        success: true,
        category: category.toUpperCase(),
        isFallback: mcqQuestions.length === 0,
        questions: questionsList.map(stripCorrectAnswer)
      });
    } catch (error) {
      return next(error);
    }
  },

  /*
  POST /api/aptitude/submit
  Grades user submitted answers server-side and updates student placement score index.
  */
  submitTest: async (req, res, next) => {
    try {
      const category = String(req.body.category || 'APTITUDE').trim().toUpperCase();
      const submittedAnswers = req.body.answers && typeof req.body.answers === 'object' ? req.body.answers : {};

      const dbQuestions = await Question.getQuestionsByCategory(category);
      const mcqQuestions = dbQuestions.filter((q) => normalizeOptions(q.options).length > 0);
      const questionsList = mcqQuestions.length > 0 ? mcqQuestions : FALLBACK_QUESTIONS;

      if (questionsList.length === 0) {
        return res.status(400).json({ success: false, message: 'No aptitude questions available to grade.' });
      }

      let score = 0;
      const review = questionsList.map((q) => {
        const selectedRaw = submittedAnswers[q.question_id];
        const selected = selectedRaw !== undefined ? String(selectedRaw).trim() : '';
        const correct = String(q.correct_answer ?? '').trim();
        const isCorrect = Boolean(selected) && selected.toLowerCase() === correct.toLowerCase();
        if (isCorrect) score++;
        return {
          question_id: q.question_id,
          question_text: q.question_text,
          selected: selected || null,
          correct_answer: correct,
          isCorrect
        };
      });

      const totalQuestions = questionsList.length;
      const percentage = Math.round((score / totalQuestions) * 100);
      const record = await Aptitude.submitTestResult(req.user.user_id, score, totalQuestions, category);

      // Recalculate dynamic statistics and update student placement score
      const stats = await Student.getDashboardStats(req.user.user_id);
      const newPlacementScore = stats.placementScore || 0;

      return res.status(200).json({
        success: true,
        message: 'Aptitude test graded and logged',
        score,
        totalQuestions,
        percentage,
        review,
        record,
        newPlacementScore
      });
    } catch (error) {
      return next(error);
    }
  },

  /*
  POST /api/aptitude/answers/submit
  Saves written subjective student answers to the database and evaluates them instantly using Gemini.
  */
  submitWrittenAnswers: async (req, res, next) => {
    try {
      const { answers } = req.body; // Array of { questionId, submittedAnswer }
      if (!answers || !Array.isArray(answers)) {
        return res.status(400).json({ success: false, message: 'Answers array is required.' });
      }

      const results = [];
      const aiService = require('../services/aiService');
      const db = require('../config/db');

      for (const ans of answers) {
        // Query database to retrieve the question text
        const qRes = await db.query('SELECT question_text FROM questions WHERE question_id = $1', [ans.questionId]);
        const questionText = qRes.rows[0] ? qRes.rows[0].question_text : 'Subjective verbal question response.';

        // Grade dynamically using Gemini AI API helper
        const evalResult = await aiService.evaluateSubjectiveAnswer(questionText, ans.submittedAnswer);

        // Submit answer with score and feedback to PostgreSQL
        const row = await Answer.submitAnswer(
          req.user.user_id,
          ans.questionId,
          ans.submittedAnswer,
          evalResult.score,
          evalResult.feedback
        );

        results.push({
          ...row,
          evaluation: evalResult
        });
      }

      return res.status(200).json({
        success: true,
        message: `Successfully logged and graded ${results.length} answers.`,
        answers: results
      });
    } catch (error) {
      return next(error);
    }
  },

  /*
  GET /api/aptitude/leaderboard
  Returns placement scores rankings.
  */
  getLeaderboard: async (req, res, next) => {
    try {
      const db = require('../config/db');
      const userId = req.user.user_id;

      // 1. Fetch all students to calculate exact rankings and stats dynamically
      const allRes = await db.query(
        `SELECT u.user_id, u.name, u.department, s.roll_no, s.placement_score, s.cgpa
         FROM users u
         JOIN students s ON u.user_id = s.student_id
         ORDER BY s.placement_score DESC, s.cgpa DESC`
      );

      const allStudents = allRes.rows;
      const totalPeers = allStudents.length;

      // 2. Find current student's stats
      const userIndex = allStudents.findIndex((st) => st.user_id === userId);
      const userRank = userIndex !== -1 ? userIndex + 1 : 0;
      const userScore = userIndex !== -1 ? Number(allStudents[userIndex].placement_score) || 0 : 0;
      const userDept = userIndex !== -1 ? allStudents[userIndex].department : '';

      // 3. Find department rank
      const deptStudents = userDept ? allStudents.filter((st) => st.department === userDept) : [];
      const deptIndex = deptStudents.findIndex((st) => st.user_id === userId);
      const userDeptRank = deptIndex !== -1 ? deptIndex + 1 : 0;
      const deptTotal = deptStudents.length;

      const deptNames = {
        CSE: 'Computer Science & Engineering',
        IT: 'Information Technology',
        ECE: 'Electronics & Communication Engineering',
        EEE: 'Electrical & Electronics Engineering'
      };
      const departmentName = deptNames[userDept] || userDept || 'All Departments';

      // 4. Calculate Score Distribution (Doughnut Chart)
      let above90 = 0,
        above80 = 0,
        above70 = 0,
        above60 = 0,
        below60 = 0;
      allStudents.forEach((st) => {
        const score = Number(st.placement_score) || 0;
        if (score >= 90) above90++;
        else if (score >= 80) above80++;
        else if (score >= 70) above70++;
        else if (score >= 60) above60++;
        else below60++;
      });

      const avgPeerScore =
        totalPeers > 0
          ? Math.round(allStudents.reduce((acc, st) => acc + (Number(st.placement_score) || 0), 0) / totalPeers)
          : 0;

      const performanceChart = [
        { month: 'Current', userScore, avgScore: avgPeerScore }
      ];

      return res.status(200).json({
        success: true,
        leaderboard: allStudents,
        currentUserStats: {
          rank: userRank,
          totalPeers,
          score: userScore,
          deptRank: userDeptRank,
          deptTotal,
          departmentName
        },
        scoreDistribution: {
          above90,
          above80,
          above70,
          above60,
          below60
        },
        performanceChart
      });
    } catch (error) {
      return next(error);
    }
  },

  /*
  GET /api/aptitude/stats
  Aggregates student historical evaluation scores.
  */
  getAptitudeStats: async (req, res, next) => {
    try {
      const db = require('../config/db');
      const studentId = req.user.user_id;

      const historyRes = await db.query(
        'SELECT test_id, score, total_questions, category, date FROM aptitude_tests WHERE student_id = $1 ORDER BY date ASC',
        [studentId]
      );

      const history = historyRes.rows;
      const testsCompleted = history.length;

      let avgScore = 0;
      let bestScore = 0;

      if (testsCompleted > 0) {
        let totalPct = 0;
        history.forEach((item) => {
          const total = Math.max(1, Number(item.total_questions) || 1);
          const pct = Math.round(((Number(item.score) || 0) / total) * 100);
          totalPct += pct;
          if (pct > bestScore) bestScore = pct;
        });
        avgScore = Math.round(totalPct / testsCompleted);
      }

      const chartData = history.map((item) => {
        const total = Math.max(1, Number(item.total_questions) || 1);
        const pct = Math.round(((Number(item.score) || 0) / total) * 100);
        const dateLabel = new Date(item.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        return {
          date: dateLabel,
          category: item.category,
          score: pct,
          rawScore: Number(item.score) || 0,
          totalQuestions: total,
          accuracy: pct
        };
      });

      return res.status(200).json({
        success: true,
        stats: {
          testsCompleted,
          avgScore,
          accuracyRate: avgScore,
          bestScore,
          history: chartData.slice().reverse(),
          chartData
        }
      });
    } catch (error) {
      return next(error);
    }
  }
};
