import "express-serve-static-core";
declare module "express-serve-static-core" {
  interface Request {
    admin?: { id: number; email: string; totpOn: number };
  }
}
