const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const pool = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ============================================================
// ИНИЦИАЛИЗАЦИЯ БАЗЫ ДАННЫХ (создание таблиц)
// ============================================================
async function initDB() {
	try {
		// Таблица пользователей (для логина)
		await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(50) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        restaurant_name VARCHAR(100) DEFAULT 'Pasta Palace KL',
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

		// Таблица отзывов
		await pool.query(`
      CREATE TABLE IF NOT EXISTS reviews (
        id SERIAL PRIMARY KEY,
        customer_name VARCHAR(100) DEFAULT 'Guest',
        food INT CHECK(food BETWEEN 1 AND 5),
        service INT CHECK(service BETWEEN 1 AND 5),
        cleanliness INT CHECK(cleanliness BETWEEN 1 AND 5),
        wait_time INT CHECK(wait_time BETWEEN 1 AND 5),
        comment TEXT DEFAULT '',
        category VARCHAR(50),
        status VARCHAR(20) DEFAULT 'new',
        created_at TIMESTAMP DEFAULT NOW(),
        resolved_at TIMESTAMP
      );
    `);

		// Создаём админа, если нет
		const bcrypt = require('bcryptjs');
		const adminExists = await pool.query("SELECT * FROM users WHERE username = 'admin'");
		if (adminExists.rows.length === 0) {
			const hash = await bcrypt.hash('password', 10);
			await pool.query(
					"INSERT INTO users (username, password_hash, restaurant_name) VALUES ($1, $2, $3)",
					['admin', hash, 'Pasta Palace KL']
			);
			console.log('✅ Админ создан: admin / password');
		}

		// Добавляем тестовые отзывы, если таблица пустая
		const count = await pool.query("SELECT COUNT(*) FROM reviews");
		if (parseInt(count.rows[0].count) === 0) {
			const testReviews = [
				["Ahmad R.", 5, 4, 5, 3, "Amazing carbonara! Slightly long wait but worth it.", "new"],
				["Siti N.", 4, 5, 4, 4, "Staff were very friendly and attentive.", "new"],
				["Raj K.", 3, 2, 4, 2, "Food was ok but service was really slow tonight.", "read"],
				["Li Wei", 5, 5, 5, 5, "Perfect evening! Best pasta in KL.", "resolved"],
				["Fatimah A.", 4, 4, 3, 3, "Restrooms could be cleaner. Food was great though.", "resolved"],
				["John T.", 5, 4, 5, 4, "Lovely ambiance, will definitely come back!", "resolved"],
				["Priya S.", 2, 3, 4, 1, "Waited 45 minutes for food. Not acceptable.", "read"],
				["Hassan M.", 5, 5, 5, 4, "Exceptional service and food quality.", "resolved"],
			];

			for (const r of testReviews) {
				await pool.query(
						`INSERT INTO reviews (customer_name, food, service, cleanliness, wait_time, comment, status, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, NOW() - INTERVAL '1 day' * $8)`,
						[r[0], r[1], r[2], r[3], r[4], r[5], r[6], Math.floor(Math.random() * 14)]
				);
			}
			console.log('✅ Добавлено 8 тестовых отзывов');
		}

	} catch (err) {
		console.error('❌ Ошибка инициализации БД:', err);
	}
}

// ============================================================
// AUTH API (часть Абдуслама)
// ============================================================
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

// Middleware проверки JWT
function authMiddleware(req, res, next) {
	const token = req.headers.authorization?.split(' ')[1];
	if (!token) return res.status(401).json({ error: 'Access denied' });

	try {
		const decoded = jwt.verify(token, process.env.JWT_SECRET);
		req.user = decoded;
		next();
	} catch (err) {
		res.status(401).json({ error: 'Invalid token' });
	}
}

// POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
	try {
		const { username, password } = req.body;

		const result = await pool.query("SELECT * FROM users WHERE username = $1", [username]);
		if (result.rows.length === 0) {
			return res.status(401).json({ error: 'Неверные учётные данные' });
		}

		const user = result.rows[0];
		const valid = await bcrypt.compare(password, user.password_hash);
		if (!valid) {
			return res.status(401).json({ error: 'Неверные учётные данные' });
		}

		const token = jwt.sign(
				{ id: user.id, username: user.username, restaurant: user.restaurant_name },
				process.env.JWT_SECRET,
				{ expiresIn: '24h' }
		);

		res.json({ token, user: { username: user.username, restaurant: user.restaurant_name } });
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

// ============================================================
// FEEDBACK CRUD API (часть Абдуслама)
// ============================================================

// GET /api/feedback — получить все отзывы (с фильтрацией)
app.get('/api/feedback', async (req, res) => {
	try {
		const { status } = req.query;
		let query = "SELECT * FROM reviews";
		const params = [];

		if (status && status !== 'all') {
			query += " WHERE status = $1";
			params.push(status);
		}

		query += " ORDER BY created_at DESC";

		const result = await pool.query(query, params);
		res.json(result.rows);
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

// POST /api/feedback — создать отзыв
app.post('/api/feedback', async (req, res) => {
	try {
		const { name, food, service, cleanliness, wait_time, comment } = req.body;

		const result = await pool.query(
				`INSERT INTO reviews (customer_name, food, service, cleanliness, wait_time, comment)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
				[name || 'Guest', food, service, cleanliness, wait_time, comment || '']
		);

		res.status(201).json(result.rows[0]);
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

// PUT /api/feedback/:id — обновить статус отзыва
app.put('/api/feedback/:id', async (req, res) => {
	try {
		const { id } = req.params;
		const { status } = req.body;

		const result = await pool.query(
				`UPDATE reviews SET status = $1, resolved_at = CASE WHEN $1 = 'resolved' THEN NOW() ELSE resolved_at END
       WHERE id = $2 RETURNING *`,
				[status, id]
		);

		if (result.rows.length === 0) {
			return res.status(404).json({ error: 'Отзыв не найден' });
		}

		res.json(result.rows[0]);
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

// DELETE /api/feedback/:id — удалить отзыв
app.delete('/api/feedback/:id', async (req, res) => {
	try {
		const { id } = req.params;
		const result = await pool.query("DELETE FROM reviews WHERE id = $1 RETURNING *", [id]);

		if (result.rows.length === 0) {
			return res.status(404).json({ error: 'Отзыв не найден' });
		}

		res.json({ message: 'Отзыв удалён' });
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

// ============================================================
// DASHBOARD API (ТВОЯ ЧАСТЬ, Жанболот)
// ============================================================

// GET /api/dashboard/stats
app.get('/api/dashboard/stats', async (req, res) => {
	try {
		const total = await pool.query("SELECT COUNT(*) FROM reviews");
		const avgRating = await pool.query(
				"SELECT ROUND(AVG((food + service + cleanliness + wait_time)::float / 4)::numeric, 1) AS avg FROM reviews"
		);
		const openIssues = await pool.query("SELECT COUNT(*) FROM reviews WHERE status = 'new'");
		const satisfaction = await pool.query(
				"SELECT ROUND(COUNT(*) FILTER (WHERE (food + service + cleanliness + wait_time) >= 16) * 100.0 / COUNT(*)) AS sat FROM reviews"
		);

		res.json({
			total: parseInt(total.rows[0].count),
			avgRating: parseFloat(avgRating.rows[0].avg) || 0,
			openIssues: parseInt(openIssues.rows[0].count),
			satisfaction: parseInt(satisfaction.rows[0].sat) || 0,
		});
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

// GET /api/dashboard/recent
app.get('/api/dashboard/recent', async (req, res) => {
	try {
		const result = await pool.query("SELECT * FROM reviews ORDER BY created_at DESC LIMIT 5");
		res.json(result.rows);
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

// GET /api/dashboard/category-scores
app.get('/api/dashboard/category-scores', async (req, res) => {
	try {
		const result = await pool.query(
				"SELECT ROUND(AVG(food)::numeric, 1) AS food, ROUND(AVG(service)::numeric, 1) AS service, ROUND(AVG(cleanliness)::numeric, 1) AS cleanliness, ROUND(AVG(wait_time)::numeric, 1) AS wait_time FROM reviews"
		);
		res.json(result.rows[0]);
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

// GET /api/dashboard/weekly-volume
app.get('/api/dashboard/weekly-volume', async (req, res) => {
	try {
		const result = await pool.query(
				`SELECT
         CASE EXTRACT(DOW FROM created_at)::int
           WHEN 1 THEN 'Mon' WHEN 2 THEN 'Tue' WHEN 3 THEN 'Wed'
           WHEN 4 THEN 'Thu' WHEN 5 THEN 'Fri' WHEN 6 THEN 'Sat' WHEN 0 THEN 'Sun'
         END AS day,
         COUNT(*) AS count
       FROM reviews
       WHERE created_at >= NOW() - INTERVAL '7 days'
       GROUP BY day
       ORDER BY MIN(created_at)`
		);
		res.json(result.rows);
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

// GET /api/analytics/complaints
app.get('/api/analytics/complaints', async (req, res) => {
	try {
		const complaints = [
			{ category: "Wait Time", condition: "wait_time <= 2" },
			{ category: "Service Quality", condition: "service <= 2" },
			{ category: "Food Quality", condition: "food <= 2" },
			{ category: "Cleanliness", condition: "cleanliness <= 2" },
			{ category: "Overall Poor", condition: "(food + service + cleanliness + wait_time) <= 10" },
		];

		const total = await pool.query("SELECT COUNT(*) FROM reviews WHERE status != 'resolved'");
		const totalCount = parseInt(total.rows[0].count) || 1;

		let results = [];
		for (const c of complaints) {
			const count = await pool.query(
					`SELECT COUNT(*) FROM reviews WHERE status != 'resolved' AND ${c.condition}`
			);
			const percent = Math.round((parseInt(count.rows[0].count) / totalCount) * 100);
			results.push({ category: c.category, percent });
		}

		results.sort((a, b) => b.percent - a.percent);
		res.json(results.slice(0, 5));
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

// GET /api/analytics/sentiment
app.get('/api/analytics/sentiment', async (req, res) => {
	try {
		const result = await pool.query(
				`SELECT
         COUNT(*) FILTER (WHERE (food + service + cleanliness + wait_time) >= 16) AS positive,
         COUNT(*) FILTER (WHERE (food + service + cleanliness + wait_time) BETWEEN 10 AND 15) AS neutral,
         COUNT(*) FILTER (WHERE (food + service + cleanliness + wait_time) <= 9) AS negative,
         COUNT(*) AS total
       FROM reviews`
		);

		const total = parseInt(result.rows[0].total) || 1;
		res.json({
			positive: Math.round((parseInt(result.rows[0].positive) / total) * 100),
			neutral: Math.round((parseInt(result.rows[0].neutral) / total) * 100),
			negative: Math.round((parseInt(result.rows[0].negative) / total) * 100),
		});
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

// GET /api/analytics/monthly-trend
app.get('/api/analytics/monthly-trend', async (req, res) => {
	try {
		const result = await pool.query(
				`SELECT
         TO_CHAR(created_at, 'Mon') AS month,
         EXTRACT(MONTH FROM created_at) AS month_num,
         ROUND(AVG((food + service + cleanliness + wait_time)::float / 4)::numeric, 1) AS avg_rating
       FROM reviews
       WHERE created_at >= NOW() - INTERVAL '6 months'
       GROUP BY month, month_num
       ORDER BY month_num`
		);
		res.json(result.rows);
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

// GET /api/reports/pdf
app.get('/api/reports/pdf', async (req, res) => {
	try {
		const PDFDocument = require('pdfkit');

		const result = await pool.query("SELECT * FROM reviews ORDER BY created_at DESC LIMIT 20");

		const doc = new PDFDocument();
		res.setHeader('Content-Type', 'application/pdf');
		res.setHeader('Content-Disposition', 'attachment; filename=tastesync-report.pdf');
		doc.pipe(res);

		doc.fontSize(20).text('TasteSync — Feedback Report', { align: 'center' });
		doc.moveDown();
		doc.fontSize(12).text(`Generated: ${new Date().toLocaleDateString()}`, { align: 'center' });
		doc.moveDown(2);

		result.rows.forEach((r, i) => {
			doc.fontSize(10).text(`${i + 1}. ${r.customer_name} | Avg: ${((r.food + r.service + r.cleanliness + r.wait_time) / 4).toFixed(1)}/5`);
			doc.fontSize(8).text(`Food: ${r.food}/5 | Service: ${r.service}/5 | Clean: ${r.cleanliness}/5 | Wait: ${r.wait_time}/5`);
			doc.fontSize(8).text(`"${r.comment}"`);
			doc.moveDown();
		});

		doc.end();
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

// GET /api/reports/excel
app.get('/api/reports/excel', async (req, res) => {
	try {
		const ExcelJS = require('exceljs');

		const result = await pool.query("SELECT * FROM reviews ORDER BY created_at DESC");

		const workbook = new ExcelJS.Workbook();
		const sheet = workbook.addWorksheet('Feedback');

		sheet.columns = [
			{ header: 'ID', key: 'id' },
			{ header: 'Customer', key: 'customer_name' },
			{ header: 'Food', key: 'food' },
			{ header: 'Service', key: 'service' },
			{ header: 'Cleanliness', key: 'cleanliness' },
			{ header: 'Wait Time', key: 'wait_time' },
			{ header: 'Comment', key: 'comment' },
			{ header: 'Status', key: 'status' },
			{ header: 'Date', key: 'created_at' },
		];

		result.rows.forEach(r => sheet.addRow(r));

		res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
		res.setHeader('Content-Disposition', 'attachment; filename=tastesync-feedback.xlsx');

		await workbook.xlsx.write(res);
		res.end();
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

// ============================================================
// ЗАПУСК СЕРВЕРА
// ============================================================
async function start() {
	await initDB();

	app.listen(PORT, () => {
		console.log(`🚀 TasteSync сервер запущен: http://localhost:${PORT}`);
	});
}

start();