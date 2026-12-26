/*
------------------------------------------------
File: placementController.js
Purpose: Manages placement officers' dashboard and statistics queries.
Responsibilities: Pulls eligible student lists, aggregates metrics by department.
Dependencies: Placement
------------------------------------------------
*/

const db = require('../config/db');
const Placement = require('../models/Placement');

function csvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function evaluateEligibility(drive, student, department) {
  const reasons = [];
  if (drive.status !== 'OPEN') {
    reasons.push(`Drive is ${drive.status.toLowerCase()}`);
  }
  if (drive.deadline && new Date(drive.deadline) < new Date()) {
    reasons.push('Application deadline has passed');
  }
  const cgpa = Number(student.cgpa || 0);
  if (cgpa < Number(drive.min_cgpa || 0)) {
    reasons.push(`CGPA ${cgpa.toFixed(2)} < required ${Number(drive.min_cgpa).toFixed(2)}`);
  }
  const backlogs = Number(student.active_backlogs || 0);
  if (backlogs > Number(drive.max_backlogs ?? 99)) {
    reasons.push(`Active backlogs ${backlogs} > max ${drive.max_backlogs}`);
  }
  const allowedDepts = Array.isArray(drive.eligible_departments)
    ? drive.eligible_departments.map((d) => String(d).toUpperCase()).filter(Boolean)
    : [];
  if (allowedDepts.length > 0 && !allowedDepts.includes(String(department || '').toUpperCase())) {
    reasons.push(`Department ${department || 'N/A'} not in [${allowedDepts.join(', ')}]`);
  }
  if (drive.batch_year && Number(student.batch_year || 0) !== Number(drive.batch_year)) {
    reasons.push(`Batch ${student.batch_year || 'N/A'} != required ${drive.batch_year}`);
  }
  const readiness = Number(student.placement_score || 0);
  if (readiness < Number(drive.min_readiness_score || 0)) {
    reasons.push(`Readiness ${readiness}% < required ${drive.min_readiness_score}%`);
  }
  return { eligible: reasons.length === 0, reasons };
}

module.exports = {
  getEligibleStudents: async (req, res, next) => {
    try {
      const minCgpa = req.query.minCgpa !== undefined ? parseFloat(String(req.query.minCgpa)) : 7.0;
      const minScore = req.query.minScore !== undefined ? parseInt(String(req.query.minScore), 10) : 60;
      const list = await Placement.getEligibleStudents(
        Number.isNaN(minCgpa) ? 7.0 : minCgpa,
        Number.isNaN(minScore) ? 60 : minScore
      );
      return res.status(200).json({ success: true, count: list.length, students: list });
    } catch (error) {
      return next(error);
    }
  },

  getDepartmentComparison: async (req, res, next) => {
    try {
      const metrics = await Placement.getDepartmentComparison();
      return res.status(200).json({ success: true, comparison: metrics });
    } catch (error) {
      return next(error);
    }
  },

  getAnalytics: async (req, res, next) => {
    try {
      const totalRes = await db.query('SELECT COUNT(*)::int as total FROM students');
      const readyRes = await db.query('SELECT COUNT(*)::int as ready FROM students WHERE placement_score >= 80');
      const needsRes = await db.query('SELECT COUNT(*)::int as needs FROM students WHERE placement_score < 80');
      const topDeptRes = await db.query(
        `SELECT u.department, AVG(s.placement_score) as avg_score
         FROM users u
         JOIN students s ON u.user_id = s.student_id
         GROUP BY u.department
         ORDER BY avg_score DESC
         LIMIT 1`
      );
      const upcomingInterviewsRes = await db.query(
        `SELECT COUNT(*)::int as count FROM live_interview_sessions WHERE status = 'SCHEDULED' AND scheduled_at >= NOW()`
      ).catch(() => ({ rows: [{ count: 0 }] }));

      return res.status(200).json({
        success: true,
        summary: {
          totalRegistered: totalRes.rows[0]?.total || 0,
          placementReady: readyRes.rows[0]?.ready || 0,
          needsTraining: needsRes.rows[0]?.needs || 0,
          topDepartment: topDeptRes.rows[0]?.department || 'N/A',
          scheduledInterviews: upcomingInterviewsRes.rows[0]?.count || 0
        }
      });
    } catch (error) {
      return next(error);
    }
  },

  /* POST /api/placement/drives */
  createDrive: async (req, res, next) => {
    try {
      const {
        company_name,
        role_title,
        ctc_lpa,
        fixed_ctc,
        location,
        description,
        min_cgpa,
        max_backlogs,
        eligible_departments,
        batch_year,
        min_readiness_score,
        deadline,
        rounds
      } = req.body;

      const deptArray = Array.isArray(eligible_departments)
        ? eligible_departments.map((d) => String(d).trim().toUpperCase()).filter(Boolean)
        : [];
      const roundsJson = JSON.stringify(
        Array.isArray(rounds) && rounds.length > 0
          ? rounds
          : ['Aptitude', 'Coding', 'Technical Interview', 'HR Interview']
      );

      const inserted = await db.query(
        `INSERT INTO placement_drives (
           company_name, role_title, ctc_lpa, fixed_ctc, location, description,
           min_cgpa, max_backlogs, eligible_departments, batch_year,
           min_readiness_score, deadline, rounds, created_by
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14)
         RETURNING *`,
        [
          company_name,
          role_title,
          ctc_lpa,
          fixed_ctc ?? null,
          location || 'Pan India',
          description || '',
          min_cgpa ?? 6.0,
          max_backlogs ?? 0,
          deptArray,
          batch_year ?? null,
          min_readiness_score ?? 0,
          deadline || null,
          roundsJson,
          req.user.user_id
        ]
      );
      const drive = inserted.rows[0];

      // Notify all students of the new campus drive (best effort)
      await db
        .query(
          `INSERT INTO notifications (user_id, message)
           SELECT s.student_id, $1 FROM students s`,
          [`New Placement Drive: ${drive.company_name} — ${drive.role_title} (${drive.ctc_lpa} LPA)`]
        )
        .catch(() => {});

      return res.status(201).json({ success: true, drive });
    } catch (error) {
      return next(error);
    }
  },

  /* GET /api/placement/drives */
  listDrives: async (req, res, next) => {
    try {
      const drivesRes = await db.query(
        `SELECT pd.*,
                (SELECT COUNT(*)::int FROM drive_applications da WHERE da.drive_id = pd.drive_id) AS applicant_count,
                (SELECT COUNT(*)::int FROM drive_applications da WHERE da.drive_id = pd.drive_id AND da.status = 'OFFERED') AS offer_count
         FROM placement_drives pd
         ORDER BY pd.created_at DESC`
      );

      let studentProfile = null;
      let myAppsMap = new Map();
      if (req.user.role === 'STUDENT') {
        const sRes = await db.query(
          `SELECT s.student_id, s.cgpa, s.active_backlogs, s.batch_year, s.placement_score, s.profile_verified, u.department
           FROM students s JOIN users u ON u.user_id = s.student_id
           WHERE s.student_id = $1`,
          [req.user.user_id]
        );
        studentProfile = sRes.rows[0] || null;
        const aRes = await db.query(
          `SELECT * FROM drive_applications WHERE student_id = $1`,
          [req.user.user_id]
        );
        for (const row of aRes.rows) {
          myAppsMap.set(row.drive_id, row);
        }
      }

      const drives = drivesRes.rows.map((d) => {
        if (studentProfile) {
          const { eligible, reasons } = evaluateEligibility(d, studentProfile, studentProfile.department);
          const application = myAppsMap.get(d.drive_id) || null;
          return { ...d, eligible, reasons, applied: Boolean(application), application };
        }
        return d;
      });

      return res.status(200).json({ success: true, drives });
    } catch (error) {
      return next(error);
    }
  },

  /* PUT /api/placement/drives/:driveId/status */
  updateDriveStatus: async (req, res, next) => {
    try {
      const { driveId } = req.params;
      const { status } = req.body;
      const updated = await db.query(
        `UPDATE placement_drives SET status = $1 WHERE drive_id = $2 RETURNING *`,
        [status, driveId]
      );
      if (updated.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Drive not found.' });
      }
      return res.status(200).json({ success: true, drive: updated.rows[0] });
    } catch (error) {
      return next(error);
    }
  },

  /* POST /api/placement/drives/:driveId/apply */
  applyToDrive: async (req, res, next) => {
    try {
      const { driveId } = req.params;
      const studentId = req.user.user_id;

      const dRes = await db.query('SELECT * FROM placement_drives WHERE drive_id = $1', [driveId]);
      if (dRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Placement drive not found.' });
      }
      const drive = dRes.rows[0];

      const sRes = await db.query(
        `SELECT s.student_id, s.cgpa, s.active_backlogs, s.batch_year, s.placement_score, s.profile_verified, u.department
         FROM students s JOIN users u ON u.user_id = s.student_id
         WHERE s.student_id = $1`,
        [studentId]
      );
      if (sRes.rows.length === 0) {
        return res.status(403).json({ success: false, message: 'Student profile not found.' });
      }
      const student = sRes.rows[0];

      const { eligible, reasons } = evaluateEligibility(drive, student, student.department);
      if (!eligible) {
        return res.status(400).json({
          success: false,
          message: `Not eligible: ${reasons.join('; ')}`,
          reasons
        });
      }

      const dup = await db.query(
        'SELECT application_id FROM drive_applications WHERE drive_id = $1 AND student_id = $2',
        [driveId, studentId]
      );
      if (dup.rows.length > 0) {
        return res.status(409).json({ success: false, message: 'You have already applied to this drive.' });
      }

      const resumeRes = await db.query(
        'SELECT resume_id FROM resumes WHERE student_id = $1 ORDER BY created_at DESC LIMIT 1',
        [studentId]
      );
      const resumeId = resumeRes.rows[0]?.resume_id || null;

      const inserted = await db.query(
        `INSERT INTO drive_applications (drive_id, student_id, resume_id, current_round, status)
         VALUES ($1, $2, $3, 'Applied', 'APPLIED')
         RETURNING *`,
        [driveId, studentId, resumeId]
      );
      return res.status(201).json({
        success: true,
        message: `Applied to ${drive.company_name} — ${drive.role_title}!`,
        application: inserted.rows[0]
      });
    } catch (error) {
      return next(error);
    }
  },

  /* GET /api/placement/my-applications */
  getMyApplications: async (req, res, next) => {
    try {
      const result = await db.query(
        `SELECT da.*, pd.company_name, pd.role_title, pd.ctc_lpa, pd.location, pd.deadline, pd.rounds, pd.status AS drive_status
         FROM drive_applications da
         JOIN placement_drives pd ON pd.drive_id = da.drive_id
         WHERE da.student_id = $1
         ORDER BY da.updated_at DESC`,
        [req.user.user_id]
      );
      return res.status(200).json({ success: true, applications: result.rows });
    } catch (error) {
      return next(error);
    }
  },

  /* GET /api/placement/drives/:driveId/applications */
  getDriveApplications: async (req, res, next) => {
    try {
      const { driveId } = req.params;
      const result = await db.query(
        `SELECT da.*, u.name, u.email, u.department,
                s.roll_no, s.cgpa, s.tenth_pct, s.twelfth_pct, s.active_backlogs,
                s.placement_score, s.profile_verified,
                r.ats_score
         FROM drive_applications da
         JOIN users u ON u.user_id = da.student_id
         JOIN students s ON s.student_id = da.student_id
         LEFT JOIN resumes r ON r.resume_id = da.resume_id
         WHERE da.drive_id = $1
         ORDER BY da.updated_at DESC`,
        [driveId]
      );
      return res.status(200).json({ success: true, applications: result.rows });
    } catch (error) {
      return next(error);
    }
  },

  /* PUT /api/placement/applications/:applicationId */
  updateApplication: async (req, res, next) => {
    try {
      const { applicationId } = req.params;
      const { current_round, status, offered_ctc, joining_date, notes } = req.body;

      const updated = await db.query(
        `UPDATE drive_applications
         SET current_round = COALESCE($1, current_round),
             status = COALESCE($2, status),
             offered_ctc = COALESCE($3, offered_ctc),
             joining_date = COALESCE($4, joining_date),
             notes = COALESCE($5, notes),
             updated_at = NOW()
         WHERE application_id = $6
         RETURNING *`,
        [
          current_round ?? null,
          status ?? null,
          offered_ctc ?? null,
          joining_date || null,
          notes ?? null,
          applicationId
        ]
      );
      if (updated.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      const appRow = updated.rows[0];
      const driveRes = await db.query('SELECT company_name, role_title FROM placement_drives WHERE drive_id = $1', [
        appRow.drive_id
      ]);
      const company = driveRes.rows[0]?.company_name || 'Placement Drive';
      const offerMsg = appRow.status === 'OFFERED' && appRow.offered_ctc ? ` (${appRow.offered_ctc} LPA)` : '';
      await db
        .query('INSERT INTO notifications (user_id, message) VALUES ($1, $2)', [
          appRow.student_id,
          `${company}: Status updated to ${appRow.status} — Round: ${appRow.current_round}${offerMsg}`
        ])
        .catch(() => {});

      return res.status(200).json({ success: true, application: appRow });
    } catch (error) {
      return next(error);
    }
  },

  /* GET /api/placement/drives/:driveId/export-csv */
  exportDriveCsv: async (req, res, next) => {
    try {
      const { driveId } = req.params;
      const dRes = await db.query('SELECT company_name, role_title FROM placement_drives WHERE drive_id = $1', [driveId]);
      if (dRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Drive not found.' });
      }
      const appsRes = await db.query(
        `SELECT u.name, u.email, u.department, s.roll_no, s.cgpa, s.tenth_pct, s.twelfth_pct,
                s.active_backlogs, s.placement_score, s.profile_verified,
                da.current_round, da.status, da.offered_ctc, da.joining_date
         FROM drive_applications da
         JOIN users u ON u.user_id = da.student_id
         JOIN students s ON s.student_id = da.student_id
         WHERE da.drive_id = $1
         ORDER BY s.placement_score DESC`,
        [driveId]
      );
      const headers = [
        'Name', 'Roll No', 'Email', 'Department', 'CGPA', '10th %', '12th %',
        'Backlogs', 'Readiness %', 'Verified', 'Current Round', 'Status', 'Offered CTC (LPA)', 'Joining Date'
      ];
      const rows = appsRes.rows.map((r) => [
        r.name, r.roll_no, r.email, r.department, r.cgpa, r.tenth_pct ?? '', r.twelfth_pct ?? '',
        r.active_backlogs ?? 0, r.placement_score ?? 0, r.profile_verified ? 'Yes' : 'No',
        r.current_round, r.status, r.offered_ctc ?? '', r.joining_date ? String(r.joining_date).slice(0, 10) : ''
      ]);
      const csv = [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
      const safeName = String(dRes.rows[0].company_name).replace(/[^a-z0-9_-]+/gi, '_');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}_shortlist.csv"`);
      return res.status(200).send(csv);
    } catch (error) {
      return next(error);
    }
  },

  /* GET /api/placement/students */
  listStudentsForVerification: async (req, res, next) => {
    try {
      const result = await db.query(
        `SELECT u.user_id, u.name, u.email, u.department,
                s.roll_no, s.year, s.cgpa, s.tenth_pct, s.twelfth_pct,
                s.active_backlogs, s.batch_year, s.placement_score,
                s.profile_verified, s.verified_at
         FROM users u
         JOIN students s ON s.student_id = u.user_id
         ORDER BY s.profile_verified ASC, u.name ASC`
      );
      return res.status(200).json({ success: true, students: result.rows });
    } catch (error) {
      return next(error);
    }
  },

  /* PUT /api/placement/students/:studentId/verify */
  verifyStudentProfile: async (req, res, next) => {
    try {
      const { studentId } = req.params;
      const { verified } = req.body;
      const updated = await db.query(
        `UPDATE students
         SET profile_verified = $1,
             verified_by = CASE WHEN $1 THEN $2::uuid ELSE NULL END,
             verified_at = CASE WHEN $1 THEN NOW() ELSE NULL END
         WHERE student_id = $3
         RETURNING student_id, roll_no, profile_verified, verified_at`,
        [Boolean(verified), req.user.user_id, studentId]
      );
      if (updated.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Student not found.' });
      }
      await db
        .query('INSERT INTO notifications (user_id, message) VALUES ($1, $2)', [
          studentId,
          verified
            ? 'Your academic profile has been verified by the Placement Cell.'
            : 'Your academic profile verification was revoked — please review your details.'
        ])
        .catch(() => {});

      return res.status(200).json({ success: true, student: updated.rows[0] });
    } catch (error) {
      return next(error);
    }
  },

  /* GET /api/placement/nirf-report */
  getNirfReport: async (req, res, next) => {
    try {
      const totalsRes = await db.query(`
        SELECT
          COUNT(*)::int AS total_students,
          COUNT(*) FILTER (WHERE profile_verified)::int AS verified_students,
          ROUND(AVG(placement_score), 1) AS avg_readiness
        FROM students
      `);
      const offersRes = await db.query(`
        SELECT da.student_id, COALESCE(da.offered_ctc, pd.ctc_lpa)::numeric AS ctc, pd.company_name, u.department
        FROM drive_applications da
        JOIN placement_drives pd ON pd.drive_id = da.drive_id
        JOIN users u ON u.user_id = da.student_id
        WHERE da.status = 'OFFERED'
        ORDER BY ctc ASC
      `);

      const offers = offersRes.rows;
      const placedIds = new Set(offers.map((o) => o.student_id));
      const ctcValues = offers.map((o) => Number(o.ctc || 0)).filter((v) => v > 0).sort((a, b) => a - b);
      const mid = Math.floor(ctcValues.length / 2);
      const medianCtc =
        ctcValues.length === 0
          ? 0
          : ctcValues.length % 2 === 1
            ? ctcValues[mid]
            : Number(((ctcValues[mid - 1] + ctcValues[mid]) / 2).toFixed(2));
      const avgCtc =
        ctcValues.length === 0
          ? 0
          : Number((ctcValues.reduce((a, b) => a + b, 0) / ctcValues.length).toFixed(2));
      const highestCtc = ctcValues.length === 0 ? 0 : ctcValues[ctcValues.length - 1];

      const totalStudents = totalsRes.rows[0]?.total_students || 0;
      const placedStudents = placedIds.size;
      const placementRate = totalStudents > 0 ? Number(((placedStudents / totalStudents) * 100).toFixed(1)) : 0;

      const byCompanyMap = new Map();
      for (const o of offers) {
        const entry = byCompanyMap.get(o.company_name) || { company: o.company_name, offers: 0, maxCtc: 0 };
        entry.offers += 1;
        entry.maxCtc = Math.max(entry.maxCtc, Number(o.ctc || 0));
        byCompanyMap.set(o.company_name, entry);
      }

      const deptRes = await db.query(`
        SELECT u.department,
               COUNT(s.student_id)::int AS total_students,
               COUNT(DISTINCT da.student_id) FILTER (WHERE da.status = 'OFFERED')::int AS placed_students,
               ROUND(AVG(s.placement_score), 1) AS avg_readiness
        FROM students s
        JOIN users u ON u.user_id = s.student_id
        LEFT JOIN drive_applications da ON da.student_id = s.student_id
        GROUP BY u.department
        ORDER BY u.department ASC
      `);

      return res.status(200).json({
        success: true,
        report: {
          generatedAt: new Date().toISOString(),
          totalStudents,
          verifiedStudents: totalsRes.rows[0]?.verified_students || 0,
          placedStudents,
          totalOffers: offers.length,
          placementRate,
          avgReadiness: Number(totalsRes.rows[0]?.avg_readiness || 0),
          medianCtc,
          avgCtc,
          highestCtc,
          byDepartment: deptRes.rows,
          byCompany: Array.from(byCompanyMap.values())
        }
      });
    } catch (error) {
      return next(error);
    }
  }
};
