export default function errorHandler(err, req, res, next) {
    console.error(err);

    // Помилка некоректного JSON
    if (err instanceof SyntaxError && err.status === 400) {
        return res.status(400).json({
            error: {
                code: 'INVALID_JSON',
                message: 'Invalid JSON request body'
            }
        });
    }

    // Внутрішня помилка сервера
    res.status(500).json({
        error: {
            code: 'INTERNAL_SERVER_ERROR',
            message: 'An internal server error occurred'
        }
    });
}