declare namespace Express {
  interface Request {
    user?: {
      user_id: string;
      name: string;
      email: string;
      role: 'STUDENT' | 'FACULTY' | 'PLACEMENT_OFFICER' | 'ADMIN';
      department: string;
    };
    auth?: {
      jti?: string;
      exp?: number;
    };
  }
}
