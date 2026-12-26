const { z } = require('zod');

const uuidString = z.string().uuid('Invalid UUID format');

const authSchemas = {
  register: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
    email: z.string().trim().email('Valid email is required').max(255),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/[a-zA-Z]/, 'Password must include a letter')
      .regex(/\d/, 'Password must include a number'),
    role: z.enum(['STUDENT', 'FACULTY', 'PLACEMENT_OFFICER', 'ADMIN']).optional(),
    department: z.string().trim().min(1).max(100).optional(),
    rollNo: z.string().trim().max(50).optional(),
    year: z.coerce.number().int().min(1).max(4).optional(),
    cgpa: z.coerce.number().min(0).max(10).optional(),
    specialization: z.string().trim().max(150).optional()
  }),
  login: z.object({
    email: z.string().trim().email('Valid email is required'),
    password: z.string().min(1, 'Password is required')
  }),
  forgotPassword: z.object({
    email: z.string().trim().email('Valid email is required')
  }),
  resetPassword: z.object({
    token: z.string().trim().min(10, 'Reset token is required'),
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[a-zA-Z]/, 'Password must include a letter')
      .regex(/\d/, 'Password must include a number')
  }),
  changePassword: z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .regex(/[a-zA-Z]/, 'Password must include a letter')
      .regex(/\d/, 'Password must include a number')
  }),
  updateProfile: z.object({
    name: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().max(50).optional(),
    department: z.string().trim().min(1).max(100).optional(),
    roll_no: z.string().trim().max(50).optional(),
    cgpa: z.coerce.number().min(0).max(10).optional(),
    year: z.coerce.number().int().min(1).max(4).optional(),
    tenth_pct: z.coerce.number().min(0).max(100).optional().nullable(),
    twelfth_pct: z.coerce.number().min(0).max(100).optional().nullable(),
    active_backlogs: z.coerce.number().int().min(0).max(50).optional(),
    batch_year: z.coerce.number().int().min(2020).max(2035).optional(),
    specialization: z.string().trim().max(150).optional()
  }),
  sendOtp: z.object({
    email: z.string().trim().email('Valid email is required').optional(),
    newEmail: z.string().trim().email('Valid email is required').optional()
  }),
  updateSettings: z.object({
    theme: z.enum(['dark', 'light']).optional(),
    accent_color: z.string().trim().max(25).optional(),
    font_size: z.string().trim().max(25).optional(),
    email_grade: z.boolean().optional(),
    weekly_summary: z.boolean().optional(),
    new_messages: z.boolean().optional(),
    upcoming_deadlines: z.boolean().optional(),
    marketing: z.boolean().optional(),
    notification_channel: z.string().trim().max(25).optional()
  })
};

const adminSchemas = {
  updateRole: z.object({
    role: z.enum(['STUDENT', 'FACULTY', 'PLACEMENT_OFFICER', 'ADMIN'])
  })
};

const facultySchemas = {
  assignStudent: z.object({
    studentId: uuidString
  }),
  createTask: z.object({
    title: z.string().trim().min(2).max(255),
    description: z.string().max(5000).optional(),
    task_type: z
      .enum([
        'MOCK_INTERVIEW',
        'GD_PRACTICE',
        'APTITUDE_TEST',
        'RESUME_REVIEW',
        'CODING_CHALLENGE',
        'READING',
        'CUSTOM'
      ])
      .optional(),
    taskType: z
      .enum([
        'MOCK_INTERVIEW',
        'GD_PRACTICE',
        'APTITUDE_TEST',
        'RESUME_REVIEW',
        'CODING_CHALLENGE',
        'READING',
        'CUSTOM'
      ])
      .optional(),
    due_date: z.string().optional().nullable(),
    dueDate: z.string().optional().nullable(),
    max_score: z.coerce.number().int().min(1).max(1000).optional(),
    instructions: z.string().max(5000).optional().nullable(),
    resources_url: z.string().max(512).optional().nullable(),
    studentIds: z.array(uuidString).optional()
  }),
  assignTask: z.object({
    studentIds: z.array(uuidString).min(1, 'At least one studentId is required')
  }),
  evaluateTask: z.object({
    score: z.coerce.number().int().min(0).max(100),
    feedback: z.string().max(3000).optional()
  }),
  importQuestions: z.object({
    questions: z
      .array(
        z.object({
          category: z.string().trim().min(1).max(100),
          question_text: z.string().trim().min(5),
          options: z.array(z.string()).optional(),
          correct_answer: z.string().optional()
        })
      )
      .min(1)
  })
};

const studentSchemas = {
  submitTask: z.object({
    submission_url: z.string().trim().max(512).optional().nullable(),
    submission_text: z.string().trim().max(10000).optional().nullable()
  }),
  assignFaculty: z.object({
    facultyId: uuidString
  })
};

const liveInterviewSchemas = {
  schedule: z.object({
    studentId: uuidString,
    facultyId: uuidString.optional(),
    title: z.string().trim().min(2).max(255).optional(),
    category: z.string().trim().min(1).max(100).optional(),
    scheduledAt: z.string().min(1, 'scheduledAt is required')
  }),
  updateStatus: z.object({
    status: z.enum(['SCHEDULED', 'LIVE', 'COMPLETED', 'CANCELLED'])
  }),
  reschedule: z.object({
    scheduledAt: z.string().min(1, 'scheduledAt is required')
  }),
  evaluate: z.object({
    communicationScore: z.coerce.number().int().min(0).max(100).optional(),
    technicalScore: z.coerce.number().int().min(0).max(100).optional(),
    confidenceScore: z.coerce.number().int().min(0).max(100).optional(),
    commScore: z.coerce.number().int().min(0).max(100).optional(),
    techScore: z.coerce.number().int().min(0).max(100).optional(),
    confScore: z.coerce.number().int().min(0).max(100).optional(),
    feedback: z.string().max(5000).optional()
  }),
  signalSend: z.object({
    sessionId: uuidString,
    signalType: z.enum(['offer', 'answer', 'ice-candidate', 'hangup']),
    payload: z.record(z.string(), z.any())
  })
};

const moduleSchemas = {
  communicationSubmit: z.object({
    exerciseId: z.string().optional(),
    prompt: z.string().trim().max(2000).optional(),
    targetSentence: z.string().trim().max(2000).optional(),
    answerText: z.string().trim().max(15000).optional(),
    responseText: z.string().trim().max(15000).optional()
  }),
  mockAiEvaluate: z.object({
    question: z.string().trim().min(1).max(2000).optional(),
    questionText: z.string().trim().min(1).max(2000).optional(),
    responseText: z.string().trim().min(1, 'Response text is required').max(15000),
    interviewId: uuidString.optional(),
    toneMetrics: z.record(z.string(), z.any()).optional()
  }),
  mockFollowUp: z.object({
    question: z.string().trim().min(1).max(2000).optional(),
    responseText: z.string().trim().min(1, 'Response text is required').max(15000),
    targetRole: z.string().trim().max(150).optional(),
    history: z
      .array(
        z.object({
          question: z.string().max(2000),
          answer: z.string().max(15000)
        })
      )
      .max(20)
      .optional()
  }),
  gdCreate: z.object({
    topic: z.string().trim().min(3).max(255)
  }),
  gdEvaluate: z.object({
    gdId: uuidString,
    studentId: uuidString,
    score: z.coerce.number().int().min(0).max(100),
    feedback: z.string().max(2000).optional()
  }),
  gdAiCoach: z.object({
    topic: z.string().trim().min(2).max(500),
    transcript: z.string().trim().min(1).max(15000).optional(),
    argument: z.string().trim().min(1).max(15000).optional()
  }),
  resumeAiRewrite: z.object({
    resumeText: z.string().trim().min(5).max(30000).optional(),
    rawText: z.string().trim().min(5).max(30000).optional(),
    sectionType: z.string().trim().max(100).optional(),
    targetRole: z.string().trim().max(150).optional()
  }),
  resumeEvaluateJson: z.object({
    resumeData: z.record(z.string(), z.any()).optional(),
    resumeJson: z.record(z.string(), z.any()).optional(),
    targetRole: z.string().trim().max(150).optional(),
    jobDescription: z.string().max(10000).optional()
  }),
  aptitudeSubmit: z.object({
    category: z.string().trim().min(1).max(100).optional(),
    answers: z.record(z.string(), z.string())
  }),
  aptitudeWrittenSubmit: z.object({
    questionId: uuidString,
    submittedAnswer: z.string().trim().min(1).max(10000)
  }),
  codingRun: z.object({
    challengeId: uuidString.optional(),
    language: z.string().trim().max(40).optional(),
    code: z.string().min(1, 'Code is required').max(50000)
  }),
  advisorAsk: z.object({
    prompt: z.string().trim().min(2).max(5000).optional(),
    query: z.string().trim().min(2).max(5000).optional(),
    question: z.string().trim().min(2).max(5000).optional(),
    context: z.record(z.string(), z.any()).optional()
  }),
  forumPost: z.object({
    title: z.string().trim().min(3).max(255),
    content: z.string().trim().min(5).max(10000)
  }),
  forumComment: z.object({
    content: z.string().trim().min(1).max(5000)
  }),
  certificateClaim: z.object({
    type: z.string().trim().min(2).max(100).optional()
  })
};

const placementSchemas = {
  createDrive: z.object({
    company_name: z.string().trim().min(2).max(150),
    role_title: z.string().trim().min(2).max(150),
    ctc_lpa: z.coerce.number().min(0).max(500),
    fixed_ctc: z.coerce.number().min(0).max(500).optional().nullable(),
    location: z.string().trim().max(150).optional(),
    description: z.string().max(5000).optional(),
    min_cgpa: z.coerce.number().min(0).max(10).optional(),
    max_backlogs: z.coerce.number().int().min(0).max(50).optional(),
    eligible_departments: z.array(z.string().trim().min(1).max(50)).optional(),
    batch_year: z.coerce.number().int().min(2020).max(2035).optional().nullable(),
    min_readiness_score: z.coerce.number().int().min(0).max(100).optional(),
    deadline: z.string().optional().nullable(),
    rounds: z.array(z.string().trim().min(1).max(100)).optional()
  }),
  updateDriveStatus: z.object({
    status: z.enum(['OPEN', 'CLOSED', 'COMPLETED'])
  }),
  updateApplication: z.object({
    current_round: z.string().trim().min(1).max(100).optional(),
    status: z.enum(['APPLIED', 'SHORTLISTED', 'OFFERED', 'REJECTED', 'WITHDRAWN']).optional(),
    offered_ctc: z.coerce.number().min(0).max(500).optional().nullable(),
    joining_date: z.string().optional().nullable(),
    notes: z.string().max(2000).optional()
  }),
  verifyStudent: z.object({
    verified: z.boolean()
  })
};

module.exports = {
  authSchemas,
  adminSchemas,
  facultySchemas,
  studentSchemas,
  liveInterviewSchemas,
  moduleSchemas,
  placementSchemas
};
