import { existsSync } from 'node:fs'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')

// Los tests nunca tocan la BD de desarrollo.
process.env.DB_NAME = process.env.DB_NAME_TEST ?? 'copiloto_test'
process.env.STAGE = 'test'
process.env.MAIL_SILENT = '1'
process.env.JWT_SECRET ??= 'secreto-solo-para-tests-unitarios-0123456789'
process.env.PAYMENT_WEBHOOK_SECRET ??= 'secreto-webhook-solo-para-tests-0123456789'
