import { Link } from 'react-router-dom'
import { Intro } from '../components/Intro'
import { api } from '../lib/api'
import { longDate, useLoad } from '../lib/useLoad'

interface Post { id: number; title: string; slug: string; category: string; excerpt: string; author: string | null; published_at: string }

export default function Articles() {
  const posts = useLoad('posts', () => api<{ posts: Post[] }>('/blog').then((r) => r.posts))
  return (
    <>
      <title>Articles | SpectraOps</title>
      <Intro title="Articles">
        <p>What we learn while testing and building, written so you can use it.</p>
      </Intro>
      <div className="listing">
        {posts.status === 'loading' && <p>Loading articles…</p>}
        {posts.status === 'failed' && <p className="problem">{posts.message}</p>}
        {posts.status === 'ready' && posts.data.length === 0 && <p>We haven’t published anything yet. Until then, <Link viewTransition to="/tools-lab">try our free tools</Link>.</p>}
        {posts.status === 'ready' && posts.data.map((post) => (
          <article key={post.id}>
            <h2><Link viewTransition to={`/blog/${post.slug}`}>{post.title}</Link></h2>
            <p>{post.excerpt.length >= 240 ? `${post.excerpt.replace(/\s+\S*$/, '')}…` : post.excerpt}</p>
            <p className="quiet">{longDate(post.published_at)}, in {post.category}</p>
          </article>
        ))}
      </div>
    </>
  )
}
