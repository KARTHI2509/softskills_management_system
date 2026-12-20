/*
 * Idempotent test/dev database seeder.
 * Creates default test accounts for STUDENT, FACULTY, PLACEMENT_OFFICER, ADMIN
 * plus sample questions, coding challenges, and forum posts.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { runMigrations } = require('./migrate');

const TEST_USERS = [
  {
    name: 'Test Admin',
    email: 'admin@test.local',
    role: 'ADMIN',
    department: 'CSE'
  },
  {
    name: 'Test Placement Officer',
    email: 'placement@test.local',
    role: 'PLACEMENT_OFFICER',
    department: 'TPO'
  },
  {
    name: 'Test Faculty',
    email: 'faculty@test.local',
    role: 'FACULTY',
    department: 'CSE',
    specialization: 'Mock Interview HR & Communication Coach'
  },
  {
    name: 'Test Student',
    email: 'student@test.local',
    role: 'STUDENT',
    department: 'CSE',
    rollNo: 'TEST2026001',
    year: 4,
    cgpa: 8.5,
    placementScore: 78
  }
];

async function runSeed() {
  await runMigrations();
  const passwordHash = await bcrypt.hash('TestPass123!', 10);
  const ids = {};

  for (const u of TEST_USERS) {
    const existing = await db.query('SELECT user_id FROM users WHERE email = $1', [u.email]);
    let userId;
    if (existing.rows.length > 0) {
      userId = existing.rows[0].user_id;
      await db.query('UPDATE users SET password_hash = $1, role = $2 WHERE user_id = $3', [
        passwordHash,
        u.role,
        userId
      ]);
    } else {
      const res = await db.query(
        `INSERT INTO users (name, email, password_hash, role, department)
         VALUES ($1, $2, $3, $4, $5) RETURNING user_id`,
        [u.name, u.email, passwordHash, u.role, u.department]
      );
      userId = res.rows[0].user_id;
    }
    ids[u.role] = userId;

    await db.query(
      `INSERT INTO user_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [userId]
    );

    if (u.role === 'FACULTY') {
      await db.query(
        `INSERT INTO faculties (faculty_id, specialization) VALUES ($1, $2) ON CONFLICT (faculty_id) DO NOTHING`,
        [userId, u.specialization]
      );
    } else if (u.role === 'STUDENT') {
      await db.query(
        `INSERT INTO students (student_id, roll_no, year, cgpa, placement_score)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (student_id) DO NOTHING`,
        [userId, u.rollNo, u.year, u.cgpa, u.placementScore]
      );
    }
  }

  // Assign test faculty to test student
  if (ids.FACULTY && ids.STUDENT) {
    await db.query(
      `INSERT INTO faculty_student_assignments (faculty_id, student_id)
       VALUES ($1, $2) ON CONFLICT (faculty_id, student_id) DO NOTHING`,
      [ids.FACULTY, ids.STUDENT]
    );
  }

  // Sample Aptitude & Communication Questions if empty
  const { rows: qCount } = await db.query('SELECT COUNT(*)::int AS cnt FROM questions');
  if (qCount[0].cnt === 0) {
    const sampleQuestions = [
      {
        category: 'APTITUDE',
        question_text: 'A train 150 m long passes a pole in 15 seconds. What is its speed in km/h?',
        options: JSON.stringify(['32 km/h', '36 km/h', '40 km/h', '45 km/h']),
        correct_answer: '36 km/h'
      },
      {
        category: 'APTITUDE',
        question_text: 'If 20% of a = b, then b% of 20 is the same as:',
        options: JSON.stringify(['4% of a', '5% of a', '20% of a', '10% of a']),
        correct_answer: '4% of a'
      },
      {
        category: 'COMMUNICATION',
        question_text: 'Which of the following best describes active listening in an interview?',
        options: JSON.stringify([
          'Interrupting to show enthusiasm',
          'Paraphrasing key points and asking clarifying questions',
          'Memorizing your next answer while the interviewer speaks',
          'Avoiding eye contact to stay focused'
        ]),
        correct_answer: 'Paraphrasing key points and asking clarifying questions'
      },
      {
        category: 'MOCK_INTERVIEW',
        question_text: 'Tell me about a challenging technical problem you solved using the STAR method.',
        options: JSON.stringify([]),
        correct_answer: ''
      }
    ];
    for (const q of sampleQuestions) {
      await db.query(
        `INSERT INTO questions (category, question_text, options, correct_answer, created_by)
         VALUES ($1, $2, $3::jsonb, $4, $5)`,
        [q.category, q.question_text, q.options, q.correct_answer, ids.FACULTY || ids.ADMIN]
      );
    }
  }

  // Sample Coding Challenges if empty
  const { rows: cCount } = await db.query('SELECT COUNT(*)::int AS cnt FROM coding_challenges');
  if (cCount[0].cnt === 0) {
    await db.query(
      `INSERT INTO coding_challenges (title, description, difficulty, test_cases)
       VALUES
       ($1, $2, 'EASY', $3::jsonb),
       ($4, $5, 'MEDIUM', $6::jsonb)`,
      [
        'Two Sum',
        'Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.',
        JSON.stringify([
          { input: 'nums = [2,7,11,15], target = 9', expected: '[0,1]' },
          { input: 'nums = [3,2,4], target = 6', expected: '[1,2]' }
        ]),
        'Valid Parentheses',
        'Given a string s containing just the characters (, ), {, }, [ and ], determine if the input string is valid.',
        JSON.stringify([
          { input: 's = "()"', expected: 'true' },
          { input: 's = "(]"', expected: 'false' }
        ])
      ]
    );
  }

  console.log('[SEED] Test accounts and sample data seeded successfully.');
  return ids;
}

if (require.main === module) {
  runSeed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[SEED] Failed:', err.message);
      process.exit(1);
    });
}

module.exports = { runSeed, TEST_USERS };
