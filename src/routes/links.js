import { Router } from 'express';
import { randomInt } from 'node:crypto';
import db from '../db.js';

const router = Router();

const alphabet =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

// Перевірка формату короткого коду
function isValidCode(code) {
    return /^[A-Za-z0-9_-]{3,32}$/.test(code);
}

// Перевірка правильної URL-адреси
function isValidUrl(value) {
    try {
        const url = new URL(value);
        return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
        return false;
    }
}

// Генерація короткого коду з 6 символів
function generateCode() {
    let code = '';

    for (let i = 0; i < 6; i++) {
        code += alphabet[randomInt(alphabet.length)];
    }

    return code;
}

// Формування відповіді про посилання
function formatLink(row, req) {
    return {
        code: row.code,
        originalUrl: row.original_url,
        shortUrl: `${req.protocol}://${req.get('host')}/${row.code}`,
        createdAt: row.created_at,
        clicks: Number(row.clicks)
    };
}

// Перевірка JSON для запитів POST і PUT
function requireJson(req, res, next) {
    if (!req.is('application/json')) {
        return res.status(415).json({
            error: {
                code: 'UNSUPPORTED_MEDIA_TYPE',
                message: 'Content-Type must be application/json'
            }
        });
    }

    next();
}

// Створення короткого посилання
router.post('/', requireJson, async (req, res) => {
    const { originalUrl, alias } = req.body ?? {};

    if (
        typeof originalUrl !== 'string' ||
        !isValidUrl(originalUrl)
    ) {
        return res.status(400).json({
            error: {
                code: 'INVALID_URL',
                message: 'A valid HTTP or HTTPS URL is required'
            }
        });
    }

    if (alias !== undefined) {
        if (
            typeof alias !== 'string' ||
            !isValidCode(alias)
        ) {
            return res.status(400).json({
                error: {
                    code: 'INVALID_ALIAS',
                    message: 'Alias must contain 3-32 letters, digits, _ or -'
                }
            });
        }
    }

    try {
        let code = alias;

        // Якщо alias не заданий, генеруємо код
        if (!code) {
            let attempts = 0;

            while (attempts < 10) {
                code = generateCode();

                const existing = await db.oneOrNone(
                    'SELECT code FROM links WHERE code = $1',
                    [code]
                );

                if (!existing) break;

                code = null;
                attempts++;
            }

            if (!code) {
                throw new Error('Could not generate unique code');
            }
        }

        const row = await db.one(
            `INSERT INTO links (code, original_url)
             VALUES ($1, $2)
             RETURNING *`,
            [code, originalUrl]
        );

        const result = formatLink(row, req);

        res
            .status(201)
            .location(result.shortUrl)
            .json(result);

    } catch (error) {
        // Перевірка конфлікту унікального коду
        if (error.code === '23505') {
            return res.status(409).json({
                error: {
                    code: 'ALIAS_CONFLICT',
                    message: 'This alias is already in use'
                }
            });
        }

        throw error;
    }
});

// Отримання всіх посилань
router.get('/', async (req, res) => {
    const rows = await db.any(
        'SELECT * FROM links ORDER BY created_at DESC'
    );

    res.json(rows.map(row => formatLink(row, req)));
});

// Отримання одного посилання
router.get('/:code', async (req, res) => {
    const { code } = req.params;

    if (!isValidCode(code)) {
        return res.status(400).json({
            error: {
                code: 'INVALID_CODE',
                message: 'Invalid short code'
            }
        });
    }

    const row = await db.oneOrNone(
        'SELECT * FROM links WHERE code = $1',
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

    res.json(formatLink(row, req));
});

// Зміна оригінальної адреси
router.put('/:code', requireJson, async (req, res) => {
    const { code } = req.params;
    const { originalUrl } = req.body ?? {};

    if (!isValidCode(code)) {
        return res.status(400).json({
            error: {
                code: 'INVALID_CODE',
                message: 'Invalid short code'
            }
        });
    }

    if (
        typeof originalUrl !== 'string' ||
        !isValidUrl(originalUrl)
    ) {
        return res.status(400).json({
            error: {
                code: 'INVALID_URL',
                message: 'A valid HTTP or HTTPS URL is required'
            }
        });
    }

    const row = await db.oneOrNone(
        `UPDATE links
         SET original_url = $2
         WHERE code = $1
         RETURNING *`,
        [code, originalUrl]
    );

    if (!row) {
        return res.status(404).json({
            error: {
                code: 'NOT_FOUND',
                message: 'Link not found'
            }
        });
    }

    res.json(formatLink(row, req));
});

// Видалення посилання
router.delete('/:code', async (req, res) => {
    const { code } = req.params;

    if (!isValidCode(code)) {
        return res.status(400).json({
            error: {
                code: 'INVALID_CODE',
                message: 'Invalid short code'
            }
        });
    }

    const result = await db.result(
        'DELETE FROM links WHERE code = $1',
        [code]
    );

    if (result.rowCount === 0) {
        return res.status(404).json({
            error: {
                code: 'NOT_FOUND',
                message: 'Link not found'
            }
        });
    }

    res.status(204).end();
});

export default router;