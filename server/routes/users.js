const express = require('express');
const { getDb } = require('../database');
const { auth, adminAuth } = require('../middleware/auth');

const router = express.Router();

// Get all categories (public)
router.get('/categories', async (req, res) => {
  try {
    const db = getDb();
    
    const categories = await new Promise((resolve, reject) => {
      db.all(`
        SELECT c.*, COUNT(p.id) as post_count
        FROM categories c
        LEFT JOIN posts p ON c.id = p.category_id AND p.status = 'published'
        GROUP BY c.id
        ORDER BY c.name
      `, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    res.json(categories);
  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all tags (public)
router.get('/tags', async (req, res) => {
  try {
    const db = getDb();
    
    const tags = await new Promise((resolve, reject) => {
      db.all(`
        SELECT t.*, COUNT(pt.post_id) as post_count
        FROM tags t
        LEFT JOIN post_tags pt ON t.id = pt.tag_id
        LEFT JOIN posts p ON pt.post_id = p.id AND p.status = 'published'
        GROUP BY t.id
        ORDER BY post_count DESC, t.name
      `, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    res.json(tags);
  } catch (error) {
    console.error('Get tags error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get blog statistics (admin only)
router.get('/stats', auth, adminAuth, async (req, res) => {
  try {
    const db = getDb();
    
    const stats = await Promise.all([
      // Total posts
      new Promise((resolve, reject) => {
        db.get('SELECT COUNT(*) as total FROM posts', (err, row) => {
          if (err) reject(err);
          else resolve(row.total);
        });
      }),
      
      // Published posts
      new Promise((resolve, reject) => {
        db.get('SELECT COUNT(*) as total FROM posts WHERE status = "published"', (err, row) => {
          if (err) reject(err);
          else resolve(row.total);
        });
      }),
      
      // Draft posts
      new Promise((resolve, reject) => {
        db.get('SELECT COUNT(*) as total FROM posts WHERE status = "draft"', (err, row) => {
          if (err) reject(err);
          else resolve(row.total);
        });
      }),
      
      // Total users
      new Promise((resolve, reject) => {
        db.get('SELECT COUNT(*) as total FROM users', (err, row) => {
          if (err) reject(err);
          else resolve(row.total);
        });
      }),
      
      // Total categories
      new Promise((resolve, reject) => {
        db.get('SELECT COUNT(*) as total FROM categories', (err, row) => {
          if (err) reject(err);
          else resolve(row.total);
        });
      }),
      
      // Total views
      new Promise((resolve, reject) => {
        db.get('SELECT SUM(view_count) as total FROM posts WHERE status = "published"', (err, row) => {
          if (err) reject(err);
          else resolve(row.total || 0);
        });
      })
    ]);
    
    res.json({
      totalPosts: stats[0],
      publishedPosts: stats[1],
      draftPosts: stats[2],
      totalUsers: stats[3],
      totalCategories: stats[4],
      totalViews: stats[5]
    });
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get recent posts (public)
router.get('/recent', async (req, res) => {
  try {
    const { limit = 5 } = req.query;
    const db = getDb();
    
    const posts = await new Promise((resolve, reject) => {
      db.all(`
        SELECT p.id, p.title, p.slug, p.excerpt, p.featured_image, p.published_at,
               u.username as author_name, c.name as category_name
        FROM posts p
        LEFT JOIN users u ON p.author_id = u.id
        LEFT JOIN categories c ON p.category_id = c.id
        WHERE p.status = 'published'
        ORDER BY p.published_at DESC
        LIMIT ?
      `, [parseInt(limit)], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    res.json(posts);
  } catch (error) {
    console.error('Get recent posts error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Search posts (public)
router.get('/search', async (req, res) => {
  try {
    const { q: query, page = 1, limit = 10 } = req.query;
    
    if (!query || query.trim().length < 2) {
      return res.status(400).json({ error: 'Search query must be at least 2 characters' });
    }
    
    const offset = (page - 1) * limit;
    const db = getDb();
    
    const posts = await new Promise((resolve, reject) => {
      db.all(`
        SELECT p.*, u.username as author_name, c.name as category_name
        FROM posts p
        LEFT JOIN users u ON p.author_id = u.id
        LEFT JOIN categories c ON p.category_id = c.id
        WHERE p.status = 'published' AND (
          p.title LIKE ? OR 
          p.content LIKE ? OR 
          p.excerpt LIKE ?
        )
        ORDER BY p.published_at DESC
        LIMIT ? OFFSET ?
      `, [
        `%${query}%`, 
        `%${query}%`, 
        `%${query}%`, 
        parseInt(limit), 
        parseInt(offset)
      ], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    // Get total count
    const count = await new Promise((resolve, reject) => {
      db.get(`
        SELECT COUNT(*) as total FROM posts p
        WHERE p.status = 'published' AND (
          p.title LIKE ? OR 
          p.content LIKE ? OR 
          p.excerpt LIKE ?
        )
      `, [`%${query}%`, `%${query}%`, `%${query}%`], (err, row) => {
        if (err) reject(err);
        else resolve(row.total);
      });
    });
    
    res.json({
      posts,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count,
        pages: Math.ceil(count / limit),
        query
      }
    });
  } catch (error) {
    console.error('Search posts error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
