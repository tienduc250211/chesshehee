import { useState } from 'react';
import { CHESS_NEWS } from '../data/chessData';

export function NewsView() {
  const [filter, setFilter] = useState('Tất cả');
  const categories = ['Tất cả', ...new Set(CHESS_NEWS.map(article => article.category))];
  return <section className="community journal">
    <h1>Bài viết về cờ</h1>
    <div className="community-row" aria-label="Chủ đề">
      {categories.map(category => <button key={category} aria-pressed={filter === category}
        onClick={() => setFilter(category)}>{category}</button>)}
    </div>
    {CHESS_NEWS.filter(article => filter === 'Tất cả' || article.category === filter).map(article =>
      <details key={article.id} className="journal-entry">
        <summary>
          <strong>{article.title}</strong>
          <small>{article.category} · {article.readTime}</small>
        </summary>
        <p>{article.summary}</p>
        <div className="article-text">{article.content}</div>
      </details>
    )}
  </section>;
}
