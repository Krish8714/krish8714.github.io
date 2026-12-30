import { getCollection } from 'astro:content';
// A post with a future pubDate stays hidden until the first build after that time.
// The daily scheduled build in .github/workflows publishes it.
export const getPosts = async () => (await getCollection('posts')).filter(p => p.data.pubDate.valueOf() <= Date.now());
