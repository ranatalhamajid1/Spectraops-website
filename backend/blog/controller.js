const db = require('../config/database');
const { InputError, oneOf, route, text } = require('../lib/input');

const getPublished = route(async (req, res) => {
    const posts = await db.all("SELECT p.id, p.title, p.slug, p.category, p.published_at, substr(p.content, 1, 240) AS excerpt, u.full_name AS author FROM blog_posts p LEFT JOIN admin_users u ON p.author_id = u.id WHERE p.status = 'published' ORDER BY p.published_at DESC LIMIT 100");
    res.json({ success: true, posts });
});

const getPost = route(async (req, res) => {
    const post = await db.get("SELECT p.title, p.slug, p.category, p.content, p.published_at, u.full_name AS author FROM blog_posts p LEFT JOIN admin_users u ON p.author_id = u.id WHERE p.slug = ? AND p.status = 'published'", [req.params.slug]);
    if (!post) return res.status(404).json({ success: false, error: 'There’s no article at this address.' });
    res.json({ success: true, post });
});

const getAll = route(async (req, res) => {
    res.json({ success: true, posts: await db.all('SELECT id, title, slug, category, status, content, published_at FROM blog_posts ORDER BY id DESC') });
});

function readPost(body) {
    const title = text(body.title, 'Title', { max: 200, required: true });
    const slug = (text(body.slug, 'Address', { max: 200 }) || title).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (!slug) throw new InputError('The address needs at least one letter or number.');
    return {
        title,
        slug,
        content: text(body.content, 'Article', { max: 100000, required: true }),
        category: text(body.category, 'Category', { max: 60 }) || 'News',
        status: oneOf(body.status || 'draft', 'Status', ['draft', 'published'])
    };
}

async function rejectTakenSlug(slug, id) {
    if (await db.get('SELECT id FROM blog_posts WHERE slug = ? AND id != ?', [slug, id])) throw new InputError('Another article already uses this address.');
}

const createPost = route(async (req, res) => {
    const post = readPost(req.body);
    await rejectTakenSlug(post.slug, 0);
    const { id } = await db.run(
        "INSERT INTO blog_posts (title, slug, content, category, author_id, status, published_at) VALUES (?, ?, ?, ?, ?, ?, CASE WHEN ? = 'published' THEN CURRENT_TIMESTAMP END)",
        [post.title, post.slug, post.content, post.category, req.user.id, post.status, post.status]
    );
    res.status(201).json({ success: true, id, slug: post.slug });
});

const updatePost = route(async (req, res) => {
    const id = Number(req.params.id);
    const post = readPost(req.body);
    await rejectTakenSlug(post.slug, id);
    const { changes } = await db.run(
        "UPDATE blog_posts SET title = ?, slug = ?, content = ?, category = ?, status = ?, published_at = CASE WHEN ? = 'published' THEN COALESCE(published_at, CURRENT_TIMESTAMP) ELSE published_at END, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [post.title, post.slug, post.content, post.category, post.status, post.status, id]
    );
    if (!changes) return res.status(404).json({ success: false, error: 'That article no longer exists.' });
    res.json({ success: true, slug: post.slug });
});

const deletePost = route(async (req, res) => {
    const { changes } = await db.run('DELETE FROM blog_posts WHERE id = ?', [Number(req.params.id)]);
    if (!changes) return res.status(404).json({ success: false, error: 'That article no longer exists.' });
    res.json({ success: true });
});

module.exports = { createPost, deletePost, getAll, getPost, getPublished, updatePost };
