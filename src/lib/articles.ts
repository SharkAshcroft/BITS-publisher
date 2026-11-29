import type { ArticleData, ArticleMeta } from "../firebase";
import { htmlToText } from "./sanitize";

export const CATEGORIES = ["School Events", "Announcements", "News", "Organization", "Features"] as const;
export type Category = (typeof CATEGORIES)[number];

type TimestampLike = { seconds: number; toDate?: () => Date } | null | undefined;

export function tsToDate(ts: TimestampLike): Date | null {
  if (!ts) return null;
  if (typeof ts.toDate === "function") return ts.toDate();
  if (typeof ts.seconds === "number") return new Date(ts.seconds * 1000);
  return null;
}

/** Published date: publishedAt when present, otherwise the last update (legacy articles). */
export function getArticleDate(article: Pick<ArticleMeta, "publishedAt" | "updatedAt" | "createdAt">): Date | null {
  return tsToDate(article.publishedAt) ?? tsToDate(article.updatedAt) ?? tsToDate(article.createdAt);
}

export function formatDate(date: Date | null, opts: Intl.DateTimeFormatOptions = { year: "numeric", month: "long", day: "numeric" }): string {
  if (!date) return "";
  return new Intl.DateTimeFormat("en-PH", opts).format(date);
}

type SnapshotLike = {
  elements?: Array<{ type?: string; imageUrl?: string; galleryImages?: string[]; content?: string }>;
  pageBackgroundImage?: string;
} | null | undefined;

const isRemoteImage = (url: unknown): url is string => typeof url === "string" && /^https?:\/\//i.test(url);

/** First usable image in an article: image element, then gallery, then page background. */
export function findCoverImage(snapshot: SnapshotLike): string | null {
  if (!snapshot) return null;
  for (const el of snapshot.elements ?? []) {
    if (el.type === "image" && isRemoteImage(el.imageUrl)) return el.imageUrl;
  }
  for (const el of snapshot.elements ?? []) {
    if (el.type === "gallery") {
      const hit = el.galleryImages?.find(isRemoteImage);
      if (hit) return hit;
    }
  }
  return isRemoteImage(snapshot.pageBackgroundImage) ? snapshot.pageBackgroundImage : null;
}

export function getCover(article: Pick<ArticleData, "coverImage" | "editorState">): string | null {
  if (isRemoteImage(article.coverImage)) return article.coverImage;
  return findCoverImage(article.editorState);
}

/** Short description: the author-written one, else the start of the first text block. */
export function getExcerpt(article: Pick<ArticleData, "description" | "editorState">, max = 180): string {
  const described = (article.description ?? "").trim();
  if (described) return described.length > max ? `${described.slice(0, max - 1).trimEnd()}…` : described;
  const first = (article.editorState as SnapshotLike)?.elements?.find((el) => el.type === "text" && htmlToText(el.content).length > 20);
  const text = htmlToText(first?.content);
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export function sortByNewest<T extends ArticleMeta>(items: T[]): T[] {
  return [...items].sort((a, b) => (getArticleDate(b)?.getTime() ?? 0) - (getArticleDate(a)?.getTime() ?? 0));
}
