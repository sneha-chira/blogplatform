const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const path = require('path');

const dbPath = path.join(__dirname, 'blog.db');
let db;

const init = () => {
  return new Promise((resolve, reject) => {
    db = new sqlite3.Database(dbPath, (err) => {
      if (err) {
        reject(err);
        return;
      }
      console.log('Connected to SQLite database');
      createTables().then(resolve).catch(reject);
    });
  });
};

const createTables = () => {
  return new Promise((resolve, reject) => {
    const tables = [
      // Users table
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT DEFAULT 'user',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      
      // Categories table
      `CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      
      // Posts table
      `CREATE TABLE IF NOT EXISTS posts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        excerpt TEXT,
        slug TEXT UNIQUE NOT NULL,
        featured_image TEXT,
        status TEXT DEFAULT 'draft',
        author_id INTEGER NOT NULL,
        category_id INTEGER,
        view_count INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        published_at DATETIME,
        FOREIGN KEY (author_id) REFERENCES users (id),
        FOREIGN KEY (category_id) REFERENCES categories (id)
      )`,
      
      // Comments table
      `CREATE TABLE IF NOT EXISTS comments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        post_id INTEGER NOT NULL,
        author_name TEXT NOT NULL,
        author_email TEXT NOT NULL,
        content TEXT NOT NULL,
        status TEXT DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (post_id) REFERENCES posts (id)
      )`,
      
      // Tags table
      `CREATE TABLE IF NOT EXISTS tags (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      
      // Post tags junction table
      `CREATE TABLE IF NOT EXISTS post_tags (
        post_id INTEGER NOT NULL,
        tag_id INTEGER NOT NULL,
        PRIMARY KEY (post_id, tag_id),
        FOREIGN KEY (post_id) REFERENCES posts (id),
        FOREIGN KEY (tag_id) REFERENCES tags (id)
      )`
    ];

    let completed = 0;
    const total = tables.length;

    tables.forEach((sql, index) => {
      db.run(sql, (err) => {
        if (err) {
          reject(err);
          return;
        }
        completed++;
        if (completed === total) {
          seedInitialData().then(resolve).catch(reject);
        }
      });
    });
  });
};

const seedInitialData = async () => {
  try {
    // Create default admin user
    const adminExists = await new Promise((resolve, reject) => {
      db.get('SELECT id FROM users WHERE username = ?', ['admin'], (err, row) => {
        if (err) reject(err);
        else resolve(!!row);
      });
    });

    if (!adminExists) {
      const hashedPassword = await bcrypt.hash('admin123', 10);
      await new Promise((resolve, reject) => {
        db.run(
          'INSERT INTO users (username, email, password, role) VALUES (?, ?, ?, ?)',
          ['admin', 'admin@blog.com', hashedPassword, 'admin'],
          (err) => {
            if (err) reject(err);
            else resolve();
          }
        );
      });
      console.log('Default admin user created (username: admin, password: admin123)');
    }

    // Create default categories
    const categories = [
      { name: 'Technology', description: 'Posts about technology and programming' },
      { name: 'Lifestyle', description: 'Posts about lifestyle and personal experiences' },
      { name: 'Travel', description: 'Travel stories and tips' },
      { name: 'Food', description: 'Food reviews and recipes' }
    ];

    for (const category of categories) {
      await new Promise((resolve, reject) => {
        db.run(
          'INSERT OR IGNORE INTO categories (name, description) VALUES (?, ?)',
          [category.name, category.description],
          (err) => {
            if (err) reject(err);
            else resolve();
          }
        );
      });
    }

    // Create sample posts
    const samplePosts = [
      {
        title: 'Welcome to Our Blog Platform',
        content: 'This is a fully functional blog platform built with modern web technologies. It features dynamic content management, user authentication, and a responsive design. You can create, edit, and manage your blog posts through the admin interface.',
        excerpt: 'Welcome to our dynamic blog platform with modern features.',
        slug: 'welcome-to-our-blog-platform',
        status: 'published',
        category_id: 1,
        author_id: 1
      },
      {
        title: 'Getting Started with React',
        content: 'React is a powerful JavaScript library for building user interfaces. In this post, we\'ll explore the basics of React components, state management, and how to build dynamic applications. React makes it easy to create interactive UIs with its component-based architecture.',
        excerpt: 'Learn the fundamentals of React development.',
        slug: 'getting-started-with-react',
        status: 'published',
        category_id: 1,
        author_id: 1
      },
      {
        title: 'The Future of Artificial Intelligence in 2024',
        content: 'Artificial Intelligence continues to evolve at an unprecedented pace. From machine learning algorithms to natural language processing, AI is transforming industries across the globe. In this comprehensive guide, we explore the latest trends, breakthrough technologies, and what the future holds for AI development.\n\nKey areas of focus include:\n• Large Language Models and their applications\n• Computer vision advancements\n• Autonomous systems and robotics\n• Ethical considerations in AI development\n• The impact on job markets and society\n\nAs we move forward, it\'s crucial to understand both the opportunities and challenges that AI presents. The technology has the potential to solve complex problems in healthcare, climate change, and education, but it also requires careful regulation and ethical oversight.',
        excerpt: 'Exploring the latest trends and future prospects of AI technology in 2024.',
        slug: 'future-of-artificial-intelligence-2024',
        status: 'published',
        category_id: 1,
        author_id: 1
      },
      {
        title: 'Cloud Computing: A Beginner\'s Guide',
        content: 'Cloud computing has revolutionized how businesses and individuals store, process, and access data. Whether you\'re a startup looking to scale quickly or an enterprise seeking cost-effective solutions, understanding cloud computing is essential.\n\nThis guide covers:\n• Types of cloud services (IaaS, PaaS, SaaS)\n• Popular cloud providers (AWS, Azure, Google Cloud)\n• Benefits and challenges of cloud adoption\n• Security considerations\n• Cost optimization strategies\n\nCloud computing offers unprecedented flexibility and scalability, allowing organizations to focus on their core business while leveraging powerful computing resources.',
        excerpt: 'Everything you need to know about cloud computing for beginners.',
        slug: 'cloud-computing-beginners-guide',
        status: 'published',
        category_id: 1,
        author_id: 1
      },
      {
        title: 'Exploring the Hidden Gems of Southeast Asia',
        content: 'Southeast Asia is a treasure trove of cultural diversity, stunning landscapes, and unforgettable experiences. While popular destinations like Bangkok and Bali attract millions, there are countless hidden gems waiting to be discovered.\n\nMust-visit destinations include:\n• Luang Prabang, Laos - A UNESCO World Heritage city with French colonial architecture\n• Bagan, Myanmar - Thousands of ancient temples dotting the landscape\n• Koh Rong Sanloem, Cambodia - Pristine beaches away from the crowds\n• El Nido, Philippines - Dramatic limestone cliffs and crystal-clear waters\n• Yogyakarta, Indonesia - Rich Javanese culture and nearby temples\n\nTravel tips for Southeast Asia:\n• Best time to visit: November to March for most countries\n• Budget planning: $30-50 per day for comfortable travel\n• Transportation: Mix of buses, trains, and domestic flights\n• Cultural etiquette: Dress modestly when visiting temples\n• Food: Don\'t miss the street food scenes in each country',
        excerpt: 'Discover the lesser-known but equally amazing destinations in Southeast Asia.',
        slug: 'hidden-gems-southeast-asia',
        status: 'published',
        category_id: 3,
        author_id: 1
      },
      {
        title: 'A Digital Nomad\'s Guide to Remote Work Travel',
        content: 'The rise of remote work has opened up incredible opportunities for location-independent professionals. Being a digital nomad allows you to explore the world while maintaining a successful career.\n\nEssential considerations for digital nomads:\n\n**Choosing Your Destinations:**\n• Reliable internet connectivity\n• Cost of living and accommodation\n• Visa requirements and duration\n• Time zone compatibility with clients\n• Safety and healthcare facilities\n\n**Top Digital Nomad Destinations:**\n• Chiang Mai, Thailand - Affordable with great infrastructure\n• Lisbon, Portugal - European charm with reasonable costs\n• Medellín, Colombia - Vibrant culture and modern amenities\n• Tbilisi, Georgia - Unique culture and growing startup scene\n• Bali, Indonesia - Tropical paradise with coworking spaces\n\n**Productivity Tips:**\n• Establish a consistent work routine\n• Invest in quality equipment (laptop, noise-canceling headphones)\n• Find reliable coworking spaces\n• Maintain work-life balance\n• Build a network of fellow nomads\n\n**Challenges to Consider:**\n• Loneliness and social connections\n• Unstable internet in some locations\n• Banking and tax implications\n• Healthcare while traveling\n• Maintaining client relationships across time zones\n\nThe digital nomad lifestyle isn\'t for everyone, but for those who crave adventure and flexibility, it offers an unparalleled way to experience the world.',
        excerpt: 'Everything you need to know about working remotely while traveling the world.',
        slug: 'digital-nomad-remote-work-travel-guide',
        status: 'published',
        category_id: 3,
        author_id: 1
      },
      {
        title: 'Cybersecurity Essentials for Small Businesses',
        content: 'In today\'s digital landscape, cybersecurity is no longer optional for businesses of any size. Small businesses are particularly vulnerable to cyber attacks, often lacking the resources and expertise of larger organizations.\n\nCommon threats facing small businesses:\n• Phishing attacks and social engineering\n• Ransomware and malware infections\n• Data breaches and identity theft\n• Weak password policies\n• Unsecured Wi-Fi networks\n\nEssential security measures:\n• Implement multi-factor authentication\n• Regular software updates and patches\n• Employee cybersecurity training\n• Data backup and recovery plans\n• Network security monitoring\n• Incident response procedures\n\nInvesting in cybersecurity may seem costly upfront, but the potential losses from a successful attack can be devastating. Start with basic measures and gradually build a comprehensive security framework.',
        excerpt: 'Protect your small business from cyber threats with these essential security practices.',
        slug: 'cybersecurity-essentials-small-businesses',
        status: 'published',
        category_id: 1,
        author_id: 1
      },
      {
        title: 'Solo Travel: A Journey of Self-Discovery',
        content: 'Solo travel is one of the most rewarding experiences you can have. It pushes you out of your comfort zone, builds confidence, and provides opportunities for genuine self-reflection and growth.\n\nBenefits of solo travel:\n• Complete freedom and flexibility in your itinerary\n• Enhanced problem-solving skills\n• Improved confidence and independence\n• Opportunities to meet new people\n• Personal growth and self-discovery\n• No compromises on activities or destinations\n\n**Tips for First-Time Solo Travelers:**\n• Start with destinations you feel comfortable with\n• Research safety considerations thoroughly\n• Stay connected with family and friends\n• Trust your instincts\n• Keep important documents and emergency contacts handy\n• Consider staying in hostels or social accommodations\n\n**Destinations Perfect for Solo Travel:**\n• Iceland - Safe, English-friendly, and stunning landscapes\n• Japan - Incredibly safe with efficient public transportation\n• New Zealand - Adventure activities and friendly locals\n• Portugal - Affordable, safe, and culturally rich\n• Costa Rica - Adventure and nature with good tourist infrastructure\n\n**Overcoming Common Fears:**\n• Loneliness: Embrace it as an opportunity for reflection\n• Safety: Research destinations and trust your instincts\n• Language barriers: Use translation apps and learn basic phrases\n• Getting lost: Sometimes the best discoveries happen when you\'re lost\n\nSolo travel teaches you that you\'re more capable than you think. It\'s an investment in yourself that pays dividends for a lifetime.',
        excerpt: 'Discover the transformative power of traveling alone and how it can change your perspective.',
        slug: 'solo-travel-journey-self-discovery',
        status: 'published',
        category_id: 3,
        author_id: 1
      }
    ];

    for (const post of samplePosts) {
      await new Promise((resolve, reject) => {
        db.run(
          `INSERT OR IGNORE INTO posts 
           (title, content, excerpt, slug, status, category_id, author_id, published_at) 
           VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
          [post.title, post.content, post.excerpt, post.slug, post.status, post.category_id, post.author_id],
          (err) => {
            if (err) reject(err);
            else resolve();
          }
        );
      });
    }

    console.log('Database initialized with sample data');
  } catch (error) {
    console.error('Error seeding initial data:', error);
  }
};

const getDb = () => {
  if (!db) {
    throw new Error('Database not initialized');
  }
  return db;
};

module.exports = {
  init,
  getDb
};
