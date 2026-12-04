// The only paid services Otsukai may buy, each a route on buy (usebuy.ai).
// The agent sees simple arguments; `toBody` builds the exact request body buy expects.
// Listed prices come from buy's catalog; the 402 quote for each request is what we actually check.
import { BUY_GATEWAY } from "./config.js";

export type RouteId = "reddit_search" | "reddit_comments" | "x_search" | "youtube_search" | "youtube_comments";

export type Route = {
  id: RouteId;
  url: string;
  listedUsd: number;
  label: string;
  description: string;
  input: {
    type: "object";
    properties: Record<string, { type: string; description: string; enum?: string[] }>;
    required: string[];
    additionalProperties: false;
  };
  toBody(args: Record<string, string>): unknown;
};

const str = (description: string, extra: { enum?: string[] } = {}) => ({ type: "string", description, ...extra });

export const ROUTES: Record<RouteId, Route> = {
  reddit_search: {
    id: "reddit_search",
    label: "Reddit search",
    url: `${BUY_GATEWAY}/v1/social/reddit/posts/search`,
    listedUsd: 0.005,
    description: "Search public Reddit posts. Returns titles, subreddits, scores and post ids (t3_...).",
    input: {
      type: "object",
      properties: {
        query: str("Search words, like a person would type into Reddit search"),
        time_range: str("How far back to look", { enum: ["all", "year", "month", "week"] }),
      },
      required: ["query", "time_range"],
      additionalProperties: false,
    },
    toBody: (a) => ({ query: a.query, type: "post", sort: "relevance", timeRange: a.time_range }),
  },
  reddit_comments: {
    id: "reddit_comments",
    label: "Reddit comments",
    url: `${BUY_GATEWAY}/v1/social/reddit/tools/tikhub-api-v1-reddit-app-fetch-post-comments`,
    listedUsd: 0.005,
    description: "Read the top comments on one Reddit post, by its post id (t3_...) from reddit_search.",
    input: {
      type: "object",
      properties: { post_id: str("Reddit post id, like t3_1abcde") },
      required: ["post_id"],
      additionalProperties: false,
    },
    toBody: (a) => ({ queryParams: { post_id: a.post_id, sort_type: "TOP", need_format: true } }),
  },
  x_search: {
    id: "x_search",
    label: "X search",
    url: `${BUY_GATEWAY}/v1/social/x/posts/search`,
    listedUsd: 0.00396,
    description: "Search public X (Twitter) posts. Supports X operators such as within_time:30d.",
    input: {
      type: "object",
      properties: { query: str("X search expression") },
      required: ["query"],
      additionalProperties: false,
    },
    toBody: (a) => ({ query: a.query, type: "top" }),
  },
  youtube_search: {
    id: "youtube_search",
    label: "YouTube search",
    url: `${BUY_GATEWAY}/v1/social/youtube/videos/search`,
    listedUsd: 0.005,
    description: "Search YouTube videos. Returns titles, channels, views and video ids.",
    input: {
      type: "object",
      properties: { query: str("Search words") },
      required: ["query"],
      additionalProperties: false,
    },
    toBody: (a) => ({ query: a.query }),
  },
  youtube_comments: {
    id: "youtube_comments",
    label: "YouTube comments",
    url: `${BUY_GATEWAY}/v1/social/youtube/tools/tikhub-api-v1-youtube-web-v2-get-video-comments`,
    listedUsd: 0.005,
    description: "Read the top comments on one YouTube video, by its 11-character video id.",
    input: {
      type: "object",
      properties: { video_id: str("YouTube video id, 11 characters") },
      required: ["video_id"],
      additionalProperties: false,
    },
    toBody: (a) => ({ queryParams: { video_id: a.video_id, sort_by: "top", language_code: "en", need_format: true } }),
  },
};

export const DEFAULT_ROUTES: RouteId[] = ["reddit_search", "reddit_comments", "x_search", "youtube_search", "youtube_comments"];
