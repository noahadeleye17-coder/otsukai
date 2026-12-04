// Free check: asks every allowed route for its price with a realistic body. Nothing is paid.
//   npx tsx scripts/quotes.ts
import { quoteOverHttp } from "../src/guard.js";
import { ROUTES, DEFAULT_ROUTES } from "../src/routes.js";

const samples: Record<string, Record<string, string>> = {
  reddit_search: { query: "kuda vs opay", time_range: "year" },
  reddit_comments: { post_id: "t3_1h2k3l4" },
  x_search: { query: "kuda bank within_time:30d" },
  youtube_search: { query: "kuda bank review" },
  youtube_comments: { video_id: "dQw4w9WgXcQ" },
};

for (const id of DEFAULT_ROUTES) {
  const route = ROUTES[id];
  const quote = await quoteOverHttp(route.url, route.toBody(samples[id]));
  console.log(id.padEnd(18), quote ? `$${quote.usd} (listed $${route.listedUsd})` : "NO QUOTE");
}
