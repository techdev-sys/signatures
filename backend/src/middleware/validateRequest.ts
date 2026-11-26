import type {
  NextFunction,
  Request,
  Response,
} from 'express';
import type { ZodType } from 'zod';

function validationMessage(error: { issues: { path: PropertyKey[]; message: string }[] }) {
  return error.issues
    .map((issue) => `${issue.path.join('.') || 'request'}: ${issue.message}`)
    .join('; ');
}

export function validateBody(schema: ZodType) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: validationMessage(result.error),
      });
    }

    req.body = result.data;
    next();
  };
}
