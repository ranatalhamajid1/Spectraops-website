import { Link, useParams } from 'react-router-dom'
import { Intro } from '../components/Intro'
import { api } from '../lib/api'
import { longDate, useLoad } from '../lib/useLoad'

interface Post { title: string; category: string; content: string; author: string | null; published_at: string }

export default function Article() {
  const { slug = '' } = useParams()
  const post = useLoad(slug, () => api<{ post: Post }>(`/blog/post/${encodeURIComponent(slug)}`).then((r) => r.post))
  if (post.status === 'loading') return <Intro plain title="Loading the article…" />
  if (post.status === 'failed') {
    return (
      <Intro title={post.missing ? 'There’s no article here' : 'The article didn’t load'}>
        <p>{post.missing ? 'It may have been removed.' : post.message} <Link viewTransition to="/blog">See all articles</Link>.</p>
      </Intro>
    )
  }
  const { title, content, author, published_at } = post.data
  return (
    <article>
      <title>{`${title} | SpectraOps`}</title>
      <Intro plain title={title}><p>{author ? `${author}, ` : ''}{longDate(published_at)}</p></Intro>
      <div className="prose">
      {/* Written as plain text: a blank line starts a paragraph, ## a heading. */}
      {content.split(/\n\s*\n/).map((block, i) => (block.startsWith('## ') ? <h2 key={i}>{block.slice(3)}</h2> : <p key={i}>{block}</p>))}
      </div>
    </article>
  )
}
