import express from 'express';
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';

import db from './db.js';
import linksRouter from './routes/links.js';
import errorHandler from './middleware/errors.js';

dotenv.config();

const app = express();

const PORT = process.env.PORT || 8080;

// Визначення шляху до файлів
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Читання специфікації OpenAPI
const openapiPath = path.resolve(__dirname, '../openapi.yaml');

const openapiFile = fs.readFileSync(openapiPath, 'utf8');
const openapiDocument = YAML.parse(openapiFile);

// Middleware для обробки JSON
app.use(express.json());

// Перевірка стану сервера та бази даних
app.get('/health', async (req, res) => {
    try {
        await db.one('SELECT 1');

        res.status(200).json({
            status: 'ok',
            database: 'connected'
        });
    } catch (error) {
        res.status(503).json({
            status: 'error',
            database: 'unavailable'
        });
    }
});

// Swagger UI
app.use(
    '/docs',
    swaggerUi.serve,
    swaggerUi.setup(openapiDocument)
);

// Маршрути API
app.use('/api/links', linksRouter);

// Головна сторінка
app.get('/', (req, res) => {
    res.json({
        message: 'URL Shortener API',
        documentation: '/docs',
        health: '/health'
    });
});

// Перенаправлення за коротким кодом
app.get('/:code', async (req, res) => {
    const { code } = req.params;

    const row = await db.oneOrNone(
        `UPDATE links
         SET clicks = clicks + 1
         WHERE code = $1
         RETURNING original_url`,
        [code]
    );

    if (!row) {
        return res.status(404).json({
            error: {
                code: 'NOT_FOUND',
                message: 'Link not found'
            }
        });
    }

    res.redirect(302, row.original_url);
});

// Обробник помилок
app.use(errorHandler);

// Запуск сервера після перевірки БД
async function startServer() {
    try {
        await db.one('SELECT 1');

        app.listen(PORT, '0.0.0.0', () => {
            console.log(`Server started on port ${PORT}`);
            console.log(`Swagger UI: http://localhost:${PORT}/docs`);
        });
    } catch (error) {
        console.error('Database connection failed:', error.message);
        process.exit(1);
    }
}

startServer();