import { z } from 'zod';

export const environmentNameSchema = z.enum(['development', 'test', 'production']);

export const serviceNameSchema = z.enum(['api', 'worker', 'web', 'admin', 'desktop']);
