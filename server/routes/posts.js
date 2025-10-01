const express = require('express');
const { getDb } = require('../database');
const { auth, adminAuth } = require('../middleware/auth');

const router = express.Router();

// Helper function to create slug from title
const createSlug = (title) => {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim('-');
};

// Get all published posts (public)
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 10, category, search } = req.query;
    const offset = (page - 1) * limit;
    
    const db = getDb();
    let query = `
      SELECT p.*, u.username as author_name, c.name as category_name,
             GROUP_CONCAT(t.name) as tags
      FROM posts p
      LEFT JOIN users u ON p.author_id = u.id
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN post_tags pt ON p.id = pt.post_id
      LEFT JOIN tags t ON pt.tag_id = t.id
      WHERE p.status = 'published'
    `;
    
    const params = [];
    
    if (category) {
      query += ' AND c.name = ?';
      params.push(category);
    }
    
    if (search) {
      query += ' AND (p.title LIKE ? OR p.content LIKE ? OR p.excerpt LIKE ?)';
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    
    query += ' GROUP BY p.id ORDER BY p.published_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));
    
    const posts = await new Promise((resolve, reject) => {
      db.all(query, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    // Get total count
    let countQuery = 'SELECT COUNT(*) as total FROM posts p WHERE p.status = "published"';
    const countParams = [];
    
    if (category) {
      countQuery += ' AND p.category_id = (SELECT id FROM categories WHERE name = ?)';
      countParams.push(category);
    }
    
    if (search) {
      countQuery += ' AND (p.title LIKE ? OR p.content LIKE ? OR p.excerpt LIKE ?)';
      countParams.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    
    const count = await new Promise((resolve, reject) => {
      db.get(countQuery, countParams, (err, row) => {
        if (err) reject(err);
        else resolve(row.total);
      });
    });
    
    res.json({
      posts: posts.map(post => ({
        ...post,
        tags: post.tags ? post.tags.split(',') : []
      })),
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count,
        pages: Math.ceil(count / limit)
      }
    });
  } catch (error) {
    console.error('Get posts error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get single post by slug (public)
router.get('/slug/:slug', async (req, res) => {
  try {
    const { slug } = req.params;
    const db = getDb();
    
    const post = await new Promise((resolve, reject) => {
      db.get(`
        SELECT p.*, u.username as author_name, c.name as category_name,
               GROUP_CONCAT(t.name) as tags
        FROM posts p
        LEFT JOIN users u ON p.author_id = u.id
        LEFT JOIN categories c ON p.category_id = c.id
        LEFT JOIN post_tags pt ON p.id = pt.post_id
        LEFT JOIN tags t ON pt.tag_id = t.id
        WHERE p.slug = ? AND p.status = 'published'
        GROUP BY p.id
      `, [slug], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
    
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }
    
    // Increment view count
    await new Promise((resolve, reject) => {
      db.run('UPDATE posts SET view_count = view_count + 1 WHERE id = ?', [post.id], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    
    res.json({
      ...post,
      tags: post.tags ? post.tags.split(',') : []
    });
  } catch (error) {
    console.error('Get post error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all posts (admin only)
router.get('/admin/all', auth, adminAuth, async (req, res) => {
  try {
    const { page = 1, limit = 10, status, category } = req.query;
    const offset = (page - 1) * limit;
    
    const db = getDb();
    let query = `
      SELECT p.*, u.username as author_name, c.name as category_name
      FROM posts p
      LEFT JOIN users u ON p.author_id = u.id
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE 1=1
    `;
    
    const params = [];
    
    if (status) {
      query += ' AND p.status = ?';
      params.push(status);
    }
    
    if (category) {
      query += ' AND c.name = ?';
      params.push(category);
    }
    
    query += ' ORDER BY p.created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));
    
    const posts = await new Promise((resolve, reject) => {
      db.all(query, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    res.json(posts);
  } catch (error) {
    console.error('Get admin posts error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get single post by ID (admin)
router.get('/admin/:id', auth, adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const db = getDb();
    
    const post = await new Promise((resolve, reject) => {
      db.get(`
        SELECT p.*, u.username as author_name, c.name as category_name
        FROM posts p
        LEFT JOIN users u ON p.author_id = u.id
        LEFT JOIN categories c ON p.category_id = c.id
        WHERE p.id = ?
      `, [id], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
    
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }
    
    res.json(post);
  } catch (error) {
    console.error('Get admin post error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Create new post (admin only)
router.post('/', auth, adminAuth, async (req, res) => {
  try {
    const { title, content, excerpt, category_id, status = 'draft' } = req.body;
    
    if (!title || !content) {
      return res.status(400).json({ error: 'Title and content are required' });
    }
    
    const slug = createSlug(title);
    const db = getDb();
    
    // Check if slug already exists
    const existingPost = await new Promise((resolve, reject) => {
      db.get('SELECT id FROM posts WHERE slug = ?', [slug], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
    
    if (existingPost) {
      return res.status(400).json({ error: 'A post with this title already exists' });
    }
    
    const result = await new Promise((resolve, reject) => {
      db.run(`
        INSERT INTO posts (title, content, excerpt, slug, status, author_id, category_id, published_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        title, 
        content, 
        excerpt || content.substring(0, 200) + '...', 
        slug, 
        status, 
        req.user.userId,
        category_id,
        status === 'published' ? new Date().toISOString() : null
      ], function(err) {
        if (err) reject(err);
        else resolve({ id: this.lastID });
      });
    });
    
    res.status(201).json({
      message: 'Post created successfully',
      postId: result.id
    });
  } catch (error) {
    console.error('Create post error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Update post (admin only)
router.put('/:id', auth, adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { title, content, excerpt, category_id, status } = req.body;
    
    const db = getDb();
    
    // Check if post exists
    const existingPost = await new Promise((resolve, reject) => {
      db.get('SELECT * FROM posts WHERE id = ?', [id], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
    
    if (!existingPost) {
      return res.status(404).json({ error: 'Post not found' });
    }
    
    const updateFields = [];
    const params = [];
    
    if (title) {
      updateFields.push('title = ?');
      params.push(title);
      
      const newSlug = createSlug(title);
      if (newSlug !== existingPost.slug) {
        // Check if new slug exists
        const slugExists = await new Promise((resolve, reject) => {
          db.get('SELECT id FROM posts WHERE slug = ? AND id != ?', [newSlug, id], (err, row) => {
            if (err) reject(err);
            else resolve(!!row);
          });
        });
        
        if (slugExists) {
          return res.status(400).json({ error: 'A post with this title already exists' });
        }
        
        updateFields.push('slug = ?');
        params.push(newSlug);
      }
    }
    
    if (content) {
      updateFields.push('content = ?');
      params.push(content);
    }
    
    if (excerpt !== undefined) {
      updateFields.push('excerpt = ?');
      params.push(excerpt);
    }
    
    if (category_id !== undefined) {
      updateFields.push('category_id = ?');
      params.push(category_id);
    }
    
    if (status !== undefined) {
      updateFields.push('status = ?');
      params.push(status);
      
      // Set published_at if status changed to published
      if (status === 'published' && existingPost.status !== 'published') {
        updateFields.push('published_at = ?');
        params.push(new Date().toISOString());
      }
    }
    
    updateFields.push('updated_at = ?');
    params.push(new Date().toISOString());
    params.push(id);
    
    await new Promise((resolve, reject) => {
      db.run(
        `UPDATE posts SET ${updateFields.join(', ')} WHERE id = ?`,
        params,
        (err) => {
          if (err) reject(err);
          else resolve();
        }
      );
    });
    
    res.json({ message: 'Post updated successfully' });
  } catch (error) {
    console.error('Update post error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Delete post (admin only)
router.delete('/:id', auth, adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const db = getDb();
    
    const result = await new Promise((resolve, reject) => {
      db.run('DELETE FROM posts WHERE id = ?', [id], function(err) {
        if (err) reject(err);
        else resolve({ changes: this.changes });
      });
    });
    
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Post not found' });
    }
    
    res.json({ message: 'Post deleted successfully' });
  } catch (error) {
    console.error('Delete post error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
