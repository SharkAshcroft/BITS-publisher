import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useNavigate, useParams } from "react-router-dom";
import "./editor.css";
import {
  createArticle,
  saveArticle,
  getArticle,
  getFirebaseErrorMessage,
  uploadImageToStorage,
  serverTimestamp,
} from "../firebase";
import { sanitizeHtml, safeUrl } from "../lib/sanitize";
import { findCoverImage } from "../lib/articles";

// ─── Types ────────────────────────────────────────────────────────────────────

type ArticleElement = {
  id: number;
  type: "title" | "heading" | "text" | "image" | "gallery" | "quote" | "divider" | "button" | "columns";
  content: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  textAlign: "left" | "center" | "right";
  lineHeight: number;
  imageUrl?: string;
  imageHeight?: number;
  galleryImages?: string[];
  link?: string;
  columnContents?: [string, string];
  marginTop?: number;
  marginBottom?: number;
  marginLeft?: number;
  marginRight?: number;
  paddingTop?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  paddingRight?: number;
  backgroundColor?: string;
  borderWidth?: number;
  borderColor?: string;
  borderStyle?: string;
  borderRadius?: number;
  width?: string;
  imageObjectFit?: "cover" | "contain" | "fill";
  imageZoom?: number;
  imagePositionX?: number;
  imagePositionY?: number;
};

type PanelTab = "design" | "background" | "layout" | "article";
type PreviewMode = "desktop" | "tablet" | "mobile";

type EditorSnapshot = {
  elements: ArticleElement[];
  articleTitle: string;
  background: string;
  pageBackground: string;
  pageBackgroundImage: string;
  pageWidth: string;
  pageShadow: boolean;
  pageRadius: string;
};

type ArticleMeta = {
  category: string;
  author: string;
  description: string;
  status: "draft" | "published";
};

type NumericStepperProps = {
  value: number | undefined;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
};

// ─── Numeric Stepper ──────────────────────────────────────────────────────────

const NumericStepper = ({ value, min, max, step = 1, onChange }: NumericStepperProps) => {
  const safeValue = value ?? 0;
  const updateValue = (nextValue: number) => {
    const parsedValue = Number.isNaN(nextValue) ? min : nextValue;
    onChange(Math.min(max, Math.max(min, parsedValue)));
  };
  return (
    <div className="inline-number-control">
      <button type="button" onClick={() => updateValue(safeValue - step)}>−</button>
      <input type="number" min={min} max={max} step={step} value={safeValue} onChange={(event) => updateValue(Number(event.target.value))} />
      <button type="button" onClick={() => updateValue(safeValue + step)}>+</button>
    </div>
  );
};

// ─── Default elements ─────────────────────────────────────────────────────────

const defaultElements = (): ArticleElement[] => [
  {
    id: 1,
    type: "title",
    fontFamily: "Inter",
    fontSize: 28,
    color: "#243447",
    textAlign: "left",
    lineHeight: 1.2,
    content: "Untitled Article",
    paddingTop: 0,
    paddingBottom: 10,
    paddingLeft: 0,
    paddingRight: 0,
    backgroundColor: "transparent",
    borderWidth: 0,
    borderColor: "transparent",
    borderStyle: "solid",
    borderRadius: 0,
    width: "100%",
  },
  {
    id: 2,
    type: "text",
    fontFamily: "Inter",
    fontSize: 15,
    color: "#243447",
    textAlign: "left",
    lineHeight: 1.6,
    content: "Start writing your article here...",
    paddingTop: 12,
    paddingBottom: 12,
    paddingLeft: 14,
    paddingRight: 14,
    backgroundColor: "transparent",
    borderWidth: 0,
    borderColor: "transparent",
    borderStyle: "solid",
    borderRadius: 0,
    width: "100%",
  },
];

// ─── Id helpers (module scope so they are not treated as render-time impurity) ─

const makeElementId = () => Date.now() + Math.floor(Math.random() * 1000);
const makeImageSlot = (label: string) =>
  `${label}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

type TemplateKind = "event" | "newsletter" | "announcement";

const ZOOM_STEPS = [50, 67, 80, 90, 100, 110, 125, 150];

function baseElement(type: ArticleElement["type"], content: string, extra: Partial<ArticleElement> = {}): ArticleElement {
  return {
    id: makeElementId(),
    type,
    content,
    fontFamily: "Inter",
    fontSize: type === "title" ? 32 : type === "heading" ? 22 : type === "quote" ? 20 : 16,
    color: type === "button" ? "#ffffff" : "#1b2b45",
    textAlign: "left",
    lineHeight: type === "title" ? 1.2 : 1.65,
    paddingTop: 10,
    paddingBottom: 10,
    paddingLeft: 14,
    paddingRight: 14,
    backgroundColor: type === "button" ? "#326cba" : "transparent",
    borderWidth: 0,
    borderColor: "transparent",
    borderStyle: "solid",
    borderRadius: type === "button" ? 8 : 0,
    width: type === "button" ? "fit-content" : "100%",
    link: type === "button" ? "#" : undefined,
    columnContents: type === "columns" ? ["Column one", "Column two"] : undefined,
    ...extra,
  };
}

function buildTemplate(kind: TemplateKind): { title: string; category: string; elements: ArticleElement[] } {
  if (kind === "event") {
    return {
      title: "Event title",
      category: "School Events",
      elements: [
        baseElement("title", "Event title"),
        baseElement("text", "One or two sentences that tell readers what this event is and who it is for."),
        baseElement("image", "Event photo"),
        baseElement("heading", "Event details"),
        baseElement("columns", "", { columnContents: ["Date and time: to be announced", "Venue: to be announced"] }),
        baseElement("heading", "What to expect"),
        baseElement("text", "Describe the program, speakers, or activities here."),
        baseElement("button", "Contact BITS", { link: "mailto:BITS_Contact@sanbeda-alabang.edu.ph" }),
      ],
    };
  }
  if (kind === "newsletter") {
    return {
      title: "Newsletter title",
      category: "News",
      elements: [
        baseElement("title", "Newsletter title"),
        baseElement("text", "A short introduction to this issue."),
        baseElement("divider", ""),
        baseElement("heading", "First story"),
        baseElement("text", "Write the first story here."),
        baseElement("image", "Story photo"),
        baseElement("divider", ""),
        baseElement("heading", "Second story"),
        baseElement("text", "Write the second story here."),
        baseElement("gallery", "Gallery"),
      ],
    };
  }
  return {
    title: "Announcement title",
    category: "Announcements",
    elements: [
      baseElement("title", "Announcement title"),
      baseElement("quote", "The key message of this announcement in one line."),
      baseElement("text", "Add the details students need to know."),
    ],
  };
}


// ─── Editor ───────────────────────────────────────────────────────────────────

export default function EditorPage() {
  // ── Routing ────────────────────────────────────────
  const navigate = useNavigate();
  const { id: routeId } = useParams<{ id: string }>();
  const [editingId, setEditingId] = useState<string | null>(routeId ?? null);

  // ── Editor state ───────────────────────────────────
  const [activeTab, setActiveTab] = useState<PanelTab>("design");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState<PreviewMode>("desktop");
  const [background, setBackground] = useState("#edf7fb");
  const [pageBackground, setPageBackground] = useState("#ffffff");
  const [pageBackgroundImage, setPageBackgroundImage] = useState("");
  const [pageWidth, setPageWidth] = useState("850");
  const [pageShadow, setPageShadow] = useState(true);
  const [pageRadius, setPageRadius] = useState("3");
  const [articleTitle, setArticleTitle] = useState("Untitled Article");
  const [elements, setElements] = useState<ArticleElement[]>(defaultElements());
  const [selectedElement, setSelectedElement] = useState<number | null>(1);
  const [draggedElement, setDraggedElement] = useState<number | null>(null);
  const [dragOverElement, setDragOverElement] = useState<number | null>(null);
  const [articleMeta, setArticleMeta] = useState<ArticleMeta>({
    category: "School Events",
    author: "",
    description: "",
    status: "draft",
  });
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "unsaved" | "error">("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [zoomIndex, setZoomIndex] = useState(ZOOM_STEPS.indexOf(100));
  const [loadingArticle, setLoadingArticle] = useState(Boolean(routeId));

  const dragFromHandle = useRef(false);
  const historyRef = useRef<EditorSnapshot[]>([]);
  const historyIndexRef = useRef(-1);
  const richTextDraftRef = useRef<Record<number, string>>({});

  const selectedArticleElement = elements.find((element) => element.id === selectedElement) ?? null;

  // ── Load article from Firebase ─────────────────────
  const loadArticle = async (id: string) => {
    try {
      const data = await getArticle(id);
      if (!data) {
        setSaveError("That article could not be found.");
        return;
      }
      const snap = data.editorState as EditorSnapshot;
      if (snap) {
        setElements(snap.elements ?? defaultElements());
        setArticleTitle(snap.articleTitle ?? "Untitled Article");
        setBackground(snap.background ?? "#edf7fb");
        setPageBackground(snap.pageBackground ?? "#ffffff");
        setPageBackgroundImage(snap.pageBackgroundImage ?? "");
        setPageWidth(snap.pageWidth ?? "850");
        setPageShadow(snap.pageShadow ?? true);
        setPageRadius(snap.pageRadius ?? "3");
      }
      setArticleMeta({
        category: data.category ?? "School Events",
        author: data.author ?? "",
        description: data.description ?? "",
        status: data.status ?? "draft",
      });
      historyRef.current = [];
      historyIndexRef.current = -1;
      setSaveStatus("saved");
    } catch (error) {
      setSaveError(getFirebaseErrorMessage(error, "Failed to load article."));
    } finally {
      setLoadingArticle(false);
    }
  };

  useEffect(() => {
    // loadArticle only sets state after awaiting Firestore; the rule cannot see through the helper.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (routeId) void loadArticle(routeId);
  }, [routeId]);

  // ── Navigation ─────────────────────────────────────
  const goToDashboard = () => navigate("/admin");
  const openArticlePage = (id: string) => navigate(`/news/${id}`);

  // ── History ────────────────────────────────────────
  const captureSnapshot = (): EditorSnapshot => ({
    elements, articleTitle, background, pageBackground,
    pageBackgroundImage, pageWidth, pageShadow, pageRadius,
  });

  const applySnapshot = (snapshot: EditorSnapshot) => {
    setElements(snapshot.elements);
    setArticleTitle(snapshot.articleTitle);
    setBackground(snapshot.background);
    setPageBackground(snapshot.pageBackground);
    setPageBackgroundImage(snapshot.pageBackgroundImage ?? "");
    setPageWidth(snapshot.pageWidth);
    setPageShadow(snapshot.pageShadow);
    setPageRadius(snapshot.pageRadius);
  };

  const saveDraftLocally = (payload: EditorSnapshot | null, id?: string | null) => {
    try {
      const key = id ? `bits-publisher-draft-${id}` : "bits-publisher-draft";
      const serialized = JSON.stringify({
        savedAt: new Date().toISOString(),
        payload,
      });
      localStorage.setItem(key, serialized);
    } catch {
      // Ignore local persistence failures.
    }
  };

  // ── Image helpers ──
  // Images are now uploaded to Firebase Storage. URLs are stored directly in
  // Firestore as plain https:// strings, so they are visible to everyone.

  const recordHistory = () => {
    const snapshot = captureSnapshot();
    const nextHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
    nextHistory.push(snapshot);
    historyRef.current = nextHistory;
    historyIndexRef.current = nextHistory.length - 1;
    setSaveStatus("unsaved");
  };

  const undo = () => {
    if (historyIndexRef.current > 0) {
      historyIndexRef.current -= 1;
      applySnapshot(historyRef.current[historyIndexRef.current]);
    }
  };

  const redo = () => {
    if (historyIndexRef.current < historyRef.current.length - 1) {
      historyIndexRef.current += 1;
      applySnapshot(historyRef.current[historyIndexRef.current]);
    }
  };

  // ── Save ───────────────────────────────────────────
  const handleSave = async (publish = false) => {
    setSaveStatus("saving");
    setSaveError(null);
    const editorState = captureSnapshot();
    // Images are already Storage URLs — safe to write to Firestore as-is
    const willBePublished = publish || articleMeta.status === "published";
    const payload = {
      title: articleTitle,
      ...articleMeta,
      status: willBePublished ? ("published" as const) : ("draft" as const),
      coverImage: findCoverImage(editorState) ?? "",
      ...(publish && articleMeta.status !== "published" ? { publishedAt: serverTimestamp() } : {}),
      editorState,
    };

    try {
      let savedId = editingId;
      if (editingId) {
        await saveArticle(editingId, payload);
      } else {
        const newId = await createArticle(payload);
        setEditingId(newId);
        savedId = newId;
        window.history.replaceState(null, "", `/admin/editor/${newId}`);
      }
      if (publish) {
        setArticleMeta((m) => ({ ...m, status: "published" }));
      }
      saveDraftLocally(editorState, savedId);
      setSaveStatus("saved");
      // Navigate to the live article page immediately after publishing
      if (publish && savedId) {
        openArticlePage(savedId);
        return;
      }
    } catch (error) {
      console.error("Firebase save failed", error);
      saveDraftLocally(editorState, editingId);
      setSaveStatus("error");
      setSaveError(`${getFirebaseErrorMessage(error, "Firebase save failed.")} Your draft was stored locally instead.`);
    }
  };

  // ── Elements ───────────────────────────────────────
  const applyTemplate = (kind: TemplateKind) => {
    const hasWork = elements.length > 2 || elements.some((el) => el.type !== "title" && el.type !== "text");
    if (hasWork && !window.confirm("Replace the current article content with this template? You can undo with Ctrl+Z.")) return;
    recordHistory();
    const template = buildTemplate(kind);
    setElements(template.elements);
    setArticleTitle(template.title);
    setArticleMeta((meta) => ({ ...meta, category: template.category }));
    setSelectedElement(template.elements[0]?.id ?? null);
  };

  const addElement = (type: ArticleElement["type"]) => {
    recordHistory();
    const newElement: ArticleElement = {
      id: makeElementId(),
      type,
      content:
        type === "title" ? articleTitle
          : type === "heading" ? "New Heading"
          : type === "text" ? "Start writing your article here..."
          : type === "quote" ? "Add an important quote here..."
          : type === "button" ? "Learn More"
          : type === "image" ? "Image Placeholder"
          : type === "gallery" ? "Gallery Placeholder"
          : type === "columns" ? "Column content"
          : "",
      fontFamily: "Inter",
      fontSize: type === "title" ? 28 : type === "heading" ? 24 : type === "quote" ? 20 : 15,
      color: type === "button" ? "#ffffff" : "#243447",
      textAlign: "left",
      lineHeight: 1.6,
      paddingTop: 12,
      paddingBottom: 12,
      paddingLeft: 14,
      paddingRight: 14,
      backgroundColor: type === "button" ? "#9dd8f2" : "transparent",
      borderWidth: type === "button" ? 1 : 0,
      borderColor: type === "button" ? "#7fc7e8" : "transparent",
      borderStyle: "solid",
      borderRadius: type === "button" ? 8 : 0,
      width: type === "button" ? "fit-content" : "100%",
      link: type === "button" ? "#" : undefined,
      columnContents: type === "columns" ? ["Column one", "Column two"] : undefined,
    };
    setElements((current) => [...current, newElement]);
    setSelectedElement(newElement.id);
  };

  const updateTitleContent = (value: string) => {
    setArticleTitle(value);
    setElements((current) => current.map((element) =>
      element.type === "title" ? { ...element, content: value } : element
    ));
  };

  const updateElementContent = (id: number, value: string) => {
    recordHistory();
    setElements((current) => {
      const next = current.map((element) =>
        element.id === id ? { ...element, content: value } : element
      );
      const targetElement = next.find((element) => element.id === id);
      if (targetElement?.type === "title") updateTitleContent(value);
      return next;
    });
  };

  const isRichTextElement = (type: ArticleElement["type"]) =>
    ["title", "heading", "text", "quote"].includes(type);

  const applyTextFormat = (command: string) => {
    if (!selectedArticleElement || !isRichTextElement(selectedArticleElement.type)) return;
    const target = document.getElementById(`rich-text-${selectedArticleElement.id}`) as HTMLElement | null;
    if (!target) return;
    target.focus();
    document.execCommand(command, false);
    updateElementContent(selectedArticleElement.id, target.innerHTML);
  };

  const updateElementStyle = (property: keyof ArticleElement, value: ArticleElement[keyof ArticleElement]) => {
    if (selectedElement === null) return;
    recordHistory();
    setElements((current) =>
      current.map((element) => element.id === selectedElement ? { ...element, [property]: value } : element)
    );
  };

  const deleteElement = (id: number) => {
    recordHistory();
    setElements((current) => current.filter((element) => element.id !== id));
    if (selectedElement === id) setSelectedElement(null);
  };

  const reorderElements = (draggedId: number, targetId: number) => {
    if (draggedId === targetId) return;
    recordHistory();
    setElements((current) => {
      const from = current.findIndex((element) => element.id === draggedId);
      const to = current.findIndex((element) => element.id === targetId);
      if (from === -1 || to === -1) return current;
      const updated = [...current];
      const [dragged] = updated.splice(from, 1);
      updated.splice(to, 0, dragged);
      return updated;
    });
  };

  const handleDragStart = (id: number) => {
    if (!dragFromHandle.current) return;
    dragFromHandle.current = false;
    setDraggedElement(id);
    setDragOverElement(null);
    setSelectedElement(id);
  };

  const handleDragEnter = (id: number) => {
    if (draggedElement !== null && draggedElement !== id) setDragOverElement(id);
  };

  useEffect(() => {
    if (draggedElement === null) return;
    const handleMouseUp = () => {
      if (draggedElement !== null && dragOverElement !== null && draggedElement !== dragOverElement) {
        reorderElements(draggedElement, dragOverElement);
      }
      setDraggedElement(null);
      setDragOverElement(null);
    };
    window.addEventListener("mouseup", handleMouseUp);
    return () => window.removeEventListener("mouseup", handleMouseUp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draggedElement, dragOverElement]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo(); else undo();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        handleSave();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
      // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elements, articleTitle, background, pageBackground, pageBackgroundImage, pageWidth, pageShadow, pageRadius, articleMeta, editingId]);

  // ── File upload helpers ────────────────────────────
  // Images are uploaded straight to Firebase Storage and their permanent
  // download URLs are stored in Firestore, so everyone can see them.

  /** Returns a stable slot name used as the Storage object path segment. */
  const imageSlot = makeImageSlot;

  /** Guaranteed article ID — creates an empty draft in Firestore if needed. */
  const ensureArticleId = async (): Promise<string> => {
    if (editingId) return editingId;
    const newId = await createArticle({
      title: articleTitle,
      ...articleMeta,
      editorState: {},
    });
    setEditingId(newId);
    return newId;
  };

  const uploadImage = async (file: File) => {
    if (!selectedElement) return;
    setSaveStatus("saving");
    try {
      const articleId = await ensureArticleId();
      const url = await uploadImageToStorage(file, articleId, imageSlot("img"));
      // recordHistory MUST come after setElements so the snapshot captures
      // the new imageUrl, not the pre-upload blank state.
      setElements((current) => {
        const next = current.map((element) =>
          element.id === selectedElement ? { ...element, imageUrl: url } : element
        );
        // Push a history entry using the updated elements array directly,
        // bypassing captureSnapshot() which would read stale React state.
        const snapshot: EditorSnapshot = {
          elements: next, articleTitle, background, pageBackground,
          pageBackgroundImage, pageWidth, pageShadow, pageRadius,
        };
        const nextHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
        nextHistory.push(snapshot);
        historyRef.current = nextHistory;
        historyIndexRef.current = nextHistory.length - 1;
        return next;
      });
      setSaveStatus("saved");
    } catch (err) {
      console.error("Image upload failed", err);
      setSaveStatus("error");
      setSaveError("Image upload failed — check Firebase Storage rules.");
    }
  };

  const uploadPageBackgroundImage = async (file: File) => {
    setSaveStatus("saving");
    try {
      const articleId = await ensureArticleId();
      const url = await uploadImageToStorage(file, articleId, imageSlot("pageBg"));
      // Push history with the NEW url directly; reading pageBackgroundImage
      // state here would still return the old value due to React batching.
      const snapshot: EditorSnapshot = {
        elements, articleTitle, background, pageBackground,
        pageBackgroundImage: url, pageWidth, pageShadow, pageRadius,
      };
      const nextHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
      nextHistory.push(snapshot);
      historyRef.current = nextHistory;
      historyIndexRef.current = nextHistory.length - 1;
      setPageBackgroundImage(url);
      setSaveStatus("saved");
    } catch (err) {
      console.error("Background upload failed", err);
      setSaveStatus("error");
      setSaveError("Image upload failed — check Firebase Storage rules.");
    }
  };

  const clearPageBackgroundImage = () => {
    recordHistory();
    setPageBackgroundImage("");
  };

  const addGalleryImage = async (file: File) => {
    if (!selectedArticleElement || selectedArticleElement.type !== "gallery") return;
    setSaveStatus("saving");
    try {
      const articleId = await ensureArticleId();
      const url = await uploadImageToStorage(file, articleId, imageSlot("gallery"));
      setElements((current) => {
        const next = current.map((element) =>
          element.id === selectedArticleElement.id
            ? { ...element, galleryImages: [...(element.galleryImages ?? []), url] }
            : element
        );
        const snapshot: EditorSnapshot = {
          elements: next, articleTitle, background, pageBackground,
          pageBackgroundImage, pageWidth, pageShadow, pageRadius,
        };
        const nextHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
        nextHistory.push(snapshot);
        historyRef.current = nextHistory;
        historyIndexRef.current = nextHistory.length - 1;
        return next;
      });
      setSaveStatus("saved");
    } catch (err) {
      console.error("Gallery upload failed", err);
      setSaveStatus("error");
      setSaveError("Image upload failed — check Firebase Storage rules.");
    }
  };

  const updateGalleryImage = async (index: number, file: File) => {
    if (!selectedArticleElement || selectedArticleElement.type !== "gallery") return;
    setSaveStatus("saving");
    try {
      const articleId = await ensureArticleId();
      const url = await uploadImageToStorage(file, articleId, imageSlot("gallery"));
      setElements((current) => {
        const next = current.map((element) => {
          if (element.id !== selectedArticleElement.id) return element;
          const nextImages = [...(element.galleryImages ?? [])];
          nextImages[index] = url;
          return { ...element, galleryImages: nextImages };
        });
        const snapshot: EditorSnapshot = {
          elements: next, articleTitle, background, pageBackground,
          pageBackgroundImage, pageWidth, pageShadow, pageRadius,
        };
        const nextHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
        nextHistory.push(snapshot);
        historyRef.current = nextHistory;
        historyIndexRef.current = nextHistory.length - 1;
        return next;
      });
      setSaveStatus("saved");
    } catch (err) {
      console.error("Gallery update failed", err);
      setSaveStatus("error");
      setSaveError("Image upload failed — check Firebase Storage rules.");
    }
  };

  const removeGalleryImage = (index: number) => {
    if (!selectedArticleElement || selectedArticleElement.type !== "gallery") return;
    recordHistory();
    setElements((current) => current.map((element) => {
      if (element.id !== selectedArticleElement.id) return element;
      const nextImages = [...(element.galleryImages ?? [])];
      nextImages.splice(index, 1);
      return { ...element, galleryImages: nextImages };
    }));
  };

  const updateColumnContent = (index: number, value: string) => {
    if (!selectedArticleElement || selectedArticleElement.type !== "columns") return;
    recordHistory();
    setElements((current) => current.map((element) => {
      if (element.id !== selectedArticleElement.id) return element;
      const nextColumns = [...(element.columnContents ?? ["", ""])];
      nextColumns[index] = value;
      return { ...element, columnContents: nextColumns as [string, string] };
    }));
  };

  // ── Rendering ──────────────────────────────────────
  const getElementBaseStyle = (element: ArticleElement): CSSProperties => ({
    fontFamily: element.fontFamily,
    fontSize: `${element.fontSize}px`,
    color: element.color,
    textAlign: element.textAlign,
    lineHeight: element.lineHeight,
    marginTop: `${element.marginTop ?? 0}px`,
    marginBottom: `${element.marginBottom ?? 0}px`,
    marginLeft: `${element.marginLeft ?? 0}px`,
    marginRight: `${element.marginRight ?? 0}px`,
    paddingTop: `${element.paddingTop ?? 0}px`,
    paddingBottom: `${element.paddingBottom ?? 0}px`,
    paddingLeft: `${element.paddingLeft ?? 0}px`,
    paddingRight: `${element.paddingRight ?? 0}px`,
    backgroundColor: element.backgroundColor ?? "transparent",
    borderWidth: `${element.borderWidth ?? 0}px`,
    borderColor: element.borderColor ?? "transparent",
    borderStyle: element.borderStyle ?? "solid",
    borderRadius: `${element.borderRadius ?? 0}px`,
    width: element.width ?? "100%",
    display: "block",
  });

  const renderElement = (element: ArticleElement, isPreview = false) => {
    const baseStyle = getElementBaseStyle(element);

    const handleEditableInput = (event: React.FormEvent<HTMLDivElement>) => {
      richTextDraftRef.current[element.id] = event.currentTarget.innerHTML;
    };

    const handleEditableBlur = (event: React.FocusEvent<HTMLDivElement>) => {
      const html = richTextDraftRef.current[element.id] ?? event.currentTarget.innerHTML;
      updateElementContent(element.id, html);
    };

    if (element.type === "title") {
      return isPreview
        ? <h1 style={baseStyle} dangerouslySetInnerHTML={{ __html: sanitizeHtml(element.content) }} />
        : <div id={`rich-text-${element.id}`} contentEditable suppressContentEditableWarning className="article-title-input" style={{ ...baseStyle, minHeight: "1.4em", cursor: "text" }} onInput={handleEditableInput} onBlur={handleEditableBlur} dangerouslySetInnerHTML={{ __html: sanitizeHtml(element.content) }} />;
    }

    if (element.type === "heading") {
      return isPreview
        ? <h2 style={baseStyle} dangerouslySetInnerHTML={{ __html: sanitizeHtml(element.content) }} />
        : <div id={`rich-text-${element.id}`} contentEditable suppressContentEditableWarning className="article-title-input" style={{ ...baseStyle, minHeight: "1.4em", cursor: "text" }} onInput={handleEditableInput} onBlur={handleEditableBlur} dangerouslySetInnerHTML={{ __html: sanitizeHtml(element.content) }} />;
    }

    if (element.type === "text") {
      return isPreview
        ? <p style={baseStyle} dangerouslySetInnerHTML={{ __html: sanitizeHtml(element.content) }} />
        : <div id={`rich-text-${element.id}`} contentEditable suppressContentEditableWarning className="article-body-input" style={{ ...baseStyle, minHeight: "1.4em", cursor: "text" }} onInput={handleEditableInput} onBlur={handleEditableBlur} dangerouslySetInnerHTML={{ __html: sanitizeHtml(element.content) }} />;
    }

    if (element.type === "quote") {
      return isPreview
        ? <blockquote style={baseStyle} dangerouslySetInnerHTML={{ __html: sanitizeHtml(element.content) }} />
        : <div id={`rich-text-${element.id}`} contentEditable suppressContentEditableWarning style={{ ...baseStyle, minHeight: "1.4em", cursor: "text" }} onInput={handleEditableInput} onBlur={handleEditableBlur} dangerouslySetInnerHTML={{ __html: sanitizeHtml(element.content) }} />;
    }

    if (element.type === "divider") return <hr />;

    if (element.type === "button") {
      return (
        <a href={safeUrl(element.link)} style={{ ...baseStyle, textDecoration: "none", display: "inline-block" }}>
          <button className="article-button" type="button">{element.content}</button>
        </a>
      );
    }

    if (element.type === "image") {
      if (element.imageUrl) {
        const imgFit = element.imageObjectFit ?? "cover";
        const zoom = element.imageZoom ?? 100;
        const posX = element.imagePositionX ?? 50;
        const posY = element.imagePositionY ?? 50;
        const imgHeight = element.imageHeight ? `${element.imageHeight}px` : "280px";
        if (imgFit === "cover" || imgFit === "fill") {
          return (
            <div style={{ ...baseStyle, height: imgHeight, overflow: "hidden", position: "relative" }}>
              <img
                src={element.imageUrl}
                alt={element.content}
                style={{
                  position: "absolute",
                  width: `${zoom}%`,
                  height: `${zoom}%`,
                  left: `${posX}%`,
                  top: `${posY}%`,
                  transform: "translate(-50%, -50%)",
                  objectFit: imgFit,
                  maxWidth: "none",
                }}
              />
            </div>
          );
        }
        return (
          <div style={{ ...baseStyle, height: imgHeight, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <img
              src={element.imageUrl}
              alt={element.content}
              style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", transform: `scale(${zoom / 100})` }}
            />
          </div>
        );
      }
      return (
        <div className="hero-placeholder" style={baseStyle}>
          <div className="hero-placeholder-icon">▣</div>
          <span>{element.content}</span>
        </div>
      );
    }

    if (element.type === "gallery") {
      const images = element.galleryImages?.length ? element.galleryImages : ["", "", ""];
      return (
        <div className="event-details" style={{ margin: "20px 0" }}>
          {images.map((image, index) => (
            <div key={`${element.id}-${index}`} className="event-detail" style={{ padding: 0, overflow: "hidden" }}>
              {image
                ? <img src={image} alt={`Gallery ${index + 1}`} style={{ width: "100%", height: 140, objectFit: "cover" }} />
                : <div style={{ minHeight: 140, display: "flex", alignItems: "center", justifyContent: "center", color: "#7c98a8" }}>Image {index + 1}</div>
              }
            </div>
          ))}
        </div>
      );
    }

    if (element.type === "columns") {
      const columns = element.columnContents ?? ["Column one", "Column two"];
      return (
        <div className="event-details" style={{ margin: "20px 0" }}>
          {columns.map((column, index) => (
            <div key={`${element.id}-${index}`} className="event-detail">
              <span className="detail-label">COLUMN {index + 1}</span>
              <strong>{column}</strong>
            </div>
          ))}
        </div>
      );
    }

    return null;
  };

  const renderEditorElement = (element: ArticleElement) => {
    const isDragged = draggedElement === element.id;
    const showPlaceholder = draggedElement !== null && dragOverElement === element.id && draggedElement !== element.id;

    return (
      <div key={element.id}>
        {showPlaceholder && <div className="reorder-placeholder" />}
        <div
          className={isDragged ? "reorder-item dragging" : "reorder-item"}
          onClick={() => setSelectedElement(element.id)}
          onMouseEnter={() => handleDragEnter(element.id)}
          style={{
            outline: selectedElement === element.id ? "2px solid #9dd8f2" : "2px solid transparent",
            outlineOffset: "5px",
            borderRadius: "6px",
            cursor: isDragged ? "grabbing" : "text",
            marginBottom: "20px",
            position: "relative",
            transition: "opacity 0.12s ease, transform 0.12s ease, box-shadow 0.12s ease",
            transform: dragOverElement === element.id && draggedElement !== element.id ? "translateY(4px)" : "translateY(0)",
          }}
        >
          {selectedElement === element.id && (
            <div
              className="element-drag-handle"
              title="Drag to reorder"
              onMouseDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
                dragFromHandle.current = true;
                handleDragStart(element.id);
              }}
            >
              ⋮⋮
            </div>
          )}
          {selectedElement === element.id && element.type !== "title" && (
            <button
              className="element-delete-button"
              onClick={(event) => {
                event.stopPropagation();
                deleteElement(element.id);
              }}
            >
              ×
            </button>
          )}
          {renderElement(element)}
        </div>
      </div>
    );
  };

  // ─── Save status label ────────────────────────────
  const saveLabel =
    saveStatus === "saving" ? "Saving…"
    : saveStatus === "saved" ? "Saved"
    : saveStatus === "error" ? "Save failed"
    : "Unsaved changes";

  // ─── Editor view ──────────────────────────────────
  return (
    <div className="app admin-root" style={{ background }}>
      {loadingArticle && <div className="editor-loading" role="status">Loading article…</div>}
      <header className="topbar">
        <div className="brand">
          <button className="back-to-dashboard" onClick={goToDashboard} title="Back to dashboard">
            ← Dashboard
          </button>
          <img src="/BITS_BLUE_LOGO.png" alt="BITS Logo" className="brand-mark-img" />
          <div>School Publication Studio</div>
        </div>

        <div className="topbar-actions">
          <span className={`save-status save-status--${saveStatus}`}>{saveLabel}</span>
          {saveError && <span className="save-error-hint">{saveError}</span>}
          <button className="secondary-button" onClick={() => setPreviewOpen(true)}>Preview</button>
          <button className="secondary-button" onClick={() => handleSave(false)}>Save</button>
          <button className="primary-button" onClick={() => handleSave(true)}>Publish</button>
        </div>
      </header>

      <main className="workspace">
        {/* Left sidebar */}
        <aside className="sidebar left-sidebar">
          <div className="sidebar-section">
            <div className="section-title">Elements</div>
            <button className="element-button" onClick={() => addElement("heading")}><span className="element-icon">T</span><span>Heading</span></button>
            <button className="element-button" onClick={() => addElement("text")}><span className="element-icon">¶</span><span>Text</span></button>
            <button className="element-button" onClick={() => addElement("image")}><span className="element-icon">▣</span><span>Image</span></button>
            <button className="element-button" onClick={() => addElement("gallery")}><span className="element-icon">▦</span><span>Gallery</span></button>
            <button className="element-button" onClick={() => addElement("quote")}><span className="element-icon">❝</span><span>Quote</span></button>
            <button className="element-button" onClick={() => addElement("divider")}><span className="element-icon">—</span><span>Divider</span></button>
            <button className="element-button" onClick={() => addElement("button")}><span className="element-icon">□</span><span>Button</span></button>
            <button className="element-button" onClick={() => addElement("columns")}><span className="element-icon">▥</span><span>Columns</span></button>
          </div>

          <div className="sidebar-section">
            <div className="section-title">Templates</div>
            <button type="button" className="template-button" onClick={() => applyTemplate("event")}><div className="template-preview event-template"><span /><span /><span /></div><strong>Event</strong><small>Announcements & events</small></button>
            <button type="button" className="template-button" onClick={() => applyTemplate("newsletter")}><div className="template-preview newsletter-template"><span /><span /><span /><span /></div><strong>Newsletter</strong><small>Multi-story publication</small></button>
            <button type="button" className="template-button" onClick={() => applyTemplate("announcement")}><div className="template-preview announcement-template"><span /><span /></div><strong>Announcement</strong><small>Short school notices</small></button>
          </div>

          <div className="sidebar-section">
            <div className="section-title">Structure</div>
            <div className="layers-box">
              {elements.map((element) => (
                <button key={element.id} className={selectedElement === element.id ? "layer-item active" : "layer-item"} onClick={() => setSelectedElement(element.id)}>
                  <span>{element.type === "heading" ? "T" : element.type === "text" ? "¶" : element.type === "image" ? "▣" : element.type === "gallery" ? "▦" : element.type === "quote" ? "❝" : element.type === "divider" ? "—" : element.type === "button" ? "□" : "▥"}</span>
                  <span>{element.type.charAt(0).toUpperCase() + element.type.slice(1)}</span>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Canvas */}
        <section className="canvas-area">
          <div className="canvas-toolbar">
            <div className="canvas-toolbar-left">
              <span className="toolbar-label">Article</span>
              <span className="toolbar-divider" />
              <button type="button" className="toolbar-button" aria-label="Zoom out" disabled={zoomIndex === 0} onClick={() => setZoomIndex((i) => Math.max(0, i - 1))}>−</button>
              <button type="button" className="zoom-value zoom-reset" title="Reset zoom" onClick={() => setZoomIndex(ZOOM_STEPS.indexOf(100))}>{ZOOM_STEPS[zoomIndex]}%</button>
              <button type="button" className="toolbar-button" aria-label="Zoom in" disabled={zoomIndex === ZOOM_STEPS.length - 1} onClick={() => setZoomIndex((i) => Math.min(ZOOM_STEPS.length - 1, i + 1))}>+</button>
            </div>
            <div className="canvas-toolbar-right">
              <button className="toolbar-button" onClick={() => setPreviewOpen(true)}>Preview</button>
              <span className={`canvas-status canvas-status--${saveStatus}`}>{saveLabel}</span>
            </div>
          </div>

          <div className="canvas-scroll" style={{ background, backgroundImage: pageBackgroundImage ? `url(${pageBackgroundImage})` : undefined, backgroundSize: "cover", backgroundPosition: "center", backgroundAttachment: "fixed" }}>
            <article className="article-canvas" style={{ zoom: ZOOM_STEPS[zoomIndex] / 100, maxWidth: `${pageWidth}px`, backgroundColor: pageBackground, borderRadius: `${pageRadius}px`, boxShadow: pageShadow ? "0 18px 45px rgba(52, 91, 111, 0.10), 0 3px 10px rgba(52, 91, 111, 0.05)" : "none" }}>
              {elements.map((element) => renderEditorElement(element))}
            </article>
          </div>
        </section>

        {/* Right panel */}
        <aside className="sidebar right-sidebar">
          <div className="panel-tabs">
            <button className={activeTab === "design" ? "panel-tab active" : "panel-tab"} onClick={() => setActiveTab("design")}>Design</button>
            <button className={activeTab === "background" ? "panel-tab active" : "panel-tab"} onClick={() => setActiveTab("background")}>Background</button>
            <button className={activeTab === "layout" ? "panel-tab active" : "panel-tab"} onClick={() => setActiveTab("layout")}>Layout</button>
            <button className={activeTab === "article" ? "panel-tab active" : "panel-tab"} onClick={() => setActiveTab("article")}>Article</button>
          </div>

          {activeTab === "design" && (
            <div className="panel-content">
              <div className="panel-heading"><h3>Design</h3><p>Customize the selected element.</p></div>
              {!selectedArticleElement ? (
                <div className="layout-card"><div><strong>No element selected</strong><small>Click an element in your article to edit it.</small></div></div>
              ) : (
                <>
                  <div className="layout-card" style={{ marginBottom: 18 }}>
                    <div className="layout-card-icon">{selectedArticleElement.type === "heading" ? "T" : selectedArticleElement.type === "text" ? "¶" : selectedArticleElement.type === "quote" ? "❝" : selectedArticleElement.type === "image" ? "▣" : selectedArticleElement.type === "gallery" ? "▦" : selectedArticleElement.type === "button" ? "□" : selectedArticleElement.type === "divider" ? "—" : "▥"}</div>
                    <div><strong>{selectedArticleElement.type.charAt(0).toUpperCase() + selectedArticleElement.type.slice(1)}</strong><small>Selected element</small></div>
                  </div>

                  {/* ── IMAGE-specific panel ── */}
                  {selectedArticleElement.type === "image" && (
                    <>
                      <div className="property">
                        <label>Image upload</label>
                        <input type="file" accept="image/*" onChange={(event) => event.target.files?.[0] && uploadImage(event.target.files[0])} />
                        {selectedArticleElement.imageUrl && <img className="image-preview" src={selectedArticleElement.imageUrl} alt="Selected" />}
                      </div>

                      <div className="property">
                        <label>Display mode</label>
                        <select value={selectedArticleElement.imageObjectFit ?? "cover"} onChange={(e) => updateElementStyle("imageObjectFit", e.target.value as "cover" | "contain" | "fill")}>
                          <option value="cover">Crop to fill (cover)</option>
                          <option value="contain">Fit inside (contain)</option>
                          <option value="fill">Stretch to fill</option>
                        </select>
                      </div>

                      <div className="property">
                        <label>Height</label>
                        <div className="prop-slider-row">
                          <NumericStepper value={selectedArticleElement.imageHeight ?? 280} min={40} max={1200} step={10} onChange={(value) => updateElementStyle("imageHeight", value)} />
                          <input type="range" min="40" max="1200" step="10" value={selectedArticleElement.imageHeight ?? 280} onChange={(event) => updateElementStyle("imageHeight", Number(event.target.value))} />
                        </div>
                      </div>

                      <div className="property">
                        <label>Zoom {selectedArticleElement.imageZoom ?? 100}%</label>
                        <div className="prop-slider-row">
                          <NumericStepper value={selectedArticleElement.imageZoom ?? 100} min={50} max={300} step={5} onChange={(value) => updateElementStyle("imageZoom", value)} />
                          <input type="range" min="50" max="300" step="5" value={selectedArticleElement.imageZoom ?? 100} onChange={(event) => updateElementStyle("imageZoom", Number(event.target.value))} />
                        </div>
                      </div>

                      {(selectedArticleElement.imageObjectFit ?? "cover") !== "contain" && (
                        <>
                          <div className="property">
                            <label>Horizontal position — {selectedArticleElement.imagePositionX ?? 50}%</label>
                            <input type="range" min="0" max="100" step="1" value={selectedArticleElement.imagePositionX ?? 50} onChange={(event) => updateElementStyle("imagePositionX", Number(event.target.value))} />
                          </div>
                          <div className="property">
                            <label>Vertical position — {selectedArticleElement.imagePositionY ?? 50}%</label>
                            <input type="range" min="0" max="100" step="1" value={selectedArticleElement.imagePositionY ?? 50} onChange={(event) => updateElementStyle("imagePositionY", Number(event.target.value))} />
                          </div>
                        </>
                      )}

                      <div className="property">
                        <label>Margin</label>
                        <div className="slider-stack">
                          {(["marginTop", "marginBottom"] as const).map((prop, i) => (
                            <div key={prop} className="slider-row">
                              <span>{["Top", "Bottom"][i]}</span>
                              <NumericStepper value={selectedArticleElement[prop] ?? 0} min={0} max={80} onChange={(value) => updateElementStyle(prop, value)} />
                              <input type="range" min="0" max="80" value={selectedArticleElement[prop] ?? 0} onChange={(event) => updateElementStyle(prop, Number(event.target.value))} className="slider-inline" />
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="property">
                        <label>Border radius</label>
                        <div className="prop-slider-row">
                          <NumericStepper value={selectedArticleElement.borderRadius ?? 0} min={0} max={50} onChange={(value) => updateElementStyle("borderRadius", value)} />
                          <input type="range" min="0" max="50" value={selectedArticleElement.borderRadius ?? 0} onChange={(event) => updateElementStyle("borderRadius", Number(event.target.value))} />
                        </div>
                      </div>
                    </>
                  )}

                  {/* ── GALLERY-specific panel ── */}
                  {selectedArticleElement.type === "gallery" && (
                    <>
                      <div className="property">
                        <label>Gallery images</label>
                        <div className="gallery-grid">
                          {(selectedArticleElement.galleryImages ?? []).map((image, index) => (
                            <div key={index} className="gallery-item">
                              {image ? <img src={image} alt={`Gallery ${index + 1}`} /> : <div className="gallery-placeholder">Add image</div>}
                              <input type="file" accept="image/*" onChange={(event) => event.target.files?.[0] && updateGalleryImage(index, event.target.files[0])} />
                              <button type="button" onClick={() => removeGalleryImage(index)}>Remove</button>
                            </div>
                          ))}
                          <button type="button" className="gallery-add-button" onClick={() => document.getElementById("gallery-upload")?.click()}>Add image</button>
                          <input id="gallery-upload" type="file" accept="image/*" style={{ display: "none" }} onChange={(event) => event.target.files?.[0] && addGalleryImage(event.target.files[0])} />
                        </div>
                      </div>

                      <div className="property">
                        <label>Margin</label>
                        <div className="slider-stack">
                          {(["marginTop", "marginBottom"] as const).map((prop, i) => (
                            <div key={prop} className="slider-row">
                              <span>{["Top", "Bottom"][i]}</span>
                              <NumericStepper value={selectedArticleElement[prop] ?? 0} min={0} max={80} onChange={(value) => updateElementStyle(prop, value)} />
                              <input type="range" min="0" max="80" value={selectedArticleElement[prop] ?? 0} onChange={(event) => updateElementStyle(prop, Number(event.target.value))} className="slider-inline" />
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  {/* ── TEXT / RICH-TEXT elements ── */}
                  {selectedArticleElement.type !== "image" && selectedArticleElement.type !== "gallery" && (
                    <>
                      {isRichTextElement(selectedArticleElement.type) && (
                        <div className="property">
                          <label>Text formatting</label>
                          <div className="rich-text-toolbar">
                            <button type="button" className="rich-text-button" onMouseDown={(event) => event.preventDefault()} onClick={() => applyTextFormat("bold")}>B</button>
                            <button type="button" className="rich-text-button" onMouseDown={(event) => event.preventDefault()} onClick={() => applyTextFormat("italic")}>I</button>
                            <button type="button" className="rich-text-button" onMouseDown={(event) => event.preventDefault()} onClick={() => applyTextFormat("underline")}>U</button>
                            <button type="button" className="rich-text-button" onMouseDown={(event) => event.preventDefault()} onClick={() => applyTextFormat("strikeThrough")}>S</button>
                          </div>
                        </div>
                      )}

                      {selectedArticleElement.type !== "divider" && (
                        <>
                          <div className="property">
                            <label>Font</label>
                            <select value={selectedArticleElement.fontFamily} onChange={(event) => updateElementStyle("fontFamily", event.target.value)}>
                              <option>Inter</option><option>Arial</option><option>Georgia</option><option>Times New Roman</option><option>Verdana</option>
                            </select>
                          </div>

                          <div className="property">
                            <label>Font size</label>
                            <div className="prop-slider-row">
                              <NumericStepper value={selectedArticleElement.fontSize ?? 15} min={8} max={96} onChange={(value) => updateElementStyle("fontSize", value)} />
                              <input type="range" min="8" max="96" value={selectedArticleElement.fontSize} onChange={(event) => updateElementStyle("fontSize", Number(event.target.value))} />
                            </div>
                          </div>

                          <div className="property">
                            <label>Text color</label>
                            <div className="color-picker-row">
                              <input type="color" value={selectedArticleElement.color} onChange={(event) => updateElementStyle("color", event.target.value)} />
                              <input type="text" value={selectedArticleElement.color} onChange={(event) => updateElementStyle("color", event.target.value)} />
                            </div>
                          </div>

                          <div className="property">
                            <label>Alignment</label>
                            <div className="alignment-buttons">
                              <button className={selectedArticleElement.textAlign === "left" ? "active" : ""} onClick={() => updateElementStyle("textAlign", "left")}>←</button>
                              <button className={selectedArticleElement.textAlign === "center" ? "active" : ""} onClick={() => updateElementStyle("textAlign", "center")}>↔</button>
                              <button className={selectedArticleElement.textAlign === "right" ? "active" : ""} onClick={() => updateElementStyle("textAlign", "right")}>→</button>
                            </div>
                          </div>

                          <div className="property">
                            <label>Line spacing</label>
                            <input type="range" min="1" max="3" step="0.1" value={selectedArticleElement.lineHeight} onChange={(event) => updateElementStyle("lineHeight", Number(event.target.value))} />
                          </div>
                        </>
                      )}

                      <div className="property">
                        <label>Margin</label>
                        <div className="slider-stack">
                          {(["marginTop", "marginBottom", "marginLeft", "marginRight"] as const).map((prop, i) => (
                            <div key={prop} className="slider-row">
                              <span>{["Top", "Btm", "Left", "Right"][i]}</span>
                              <NumericStepper value={selectedArticleElement[prop] ?? 0} min={0} max={80} onChange={(value) => updateElementStyle(prop, value)} />
                              <input type="range" min="0" max="80" value={selectedArticleElement[prop] ?? 0} onChange={(event) => updateElementStyle(prop, Number(event.target.value))} className="slider-inline" />
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="property">
                        <label>Padding</label>
                        <div className="slider-stack">
                          {(["paddingTop", "paddingBottom", "paddingLeft", "paddingRight"] as const).map((prop, i) => (
                            <div key={prop} className="slider-row">
                              <span>{["Top", "Btm", "Left", "Right"][i]}</span>
                              <NumericStepper value={selectedArticleElement[prop] ?? 0} min={0} max={80} onChange={(value) => updateElementStyle(prop, value)} />
                              <input type="range" min="0" max="80" value={selectedArticleElement[prop] ?? 0} onChange={(event) => updateElementStyle(prop, Number(event.target.value))} className="slider-inline" />
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="property"><label>Background</label><div className="color-picker-row"><input type="color" value={selectedArticleElement.backgroundColor ?? "#ffffff"} onChange={(event) => updateElementStyle("backgroundColor", event.target.value)} /><input type="text" value={selectedArticleElement.backgroundColor ?? "#ffffff"} onChange={(event) => updateElementStyle("backgroundColor", event.target.value)} /></div></div>
                      <div className="property">
                        <label>Border</label>
                        <div className="property-row">
                          <input type="number" value={selectedArticleElement.borderWidth ?? 0} onChange={(event) => updateElementStyle("borderWidth", Number(event.target.value))} />
                          <input type="text" value={selectedArticleElement.borderColor ?? "#dce8ee"} onChange={(event) => updateElementStyle("borderColor", event.target.value)} />
                        </div>
                        <div className="prop-slider-row" style={{ marginTop: 8 }}>
                          <NumericStepper value={selectedArticleElement.borderRadius ?? 0} min={0} max={50} onChange={(value) => updateElementStyle("borderRadius", value)} />
                          <input type="range" min="0" max="25" value={selectedArticleElement.borderRadius ?? 0} onChange={(event) => updateElementStyle("borderRadius", Number(event.target.value))} />
                        </div>
                      </div>
                      <div className="property"><label>Width</label><input type="text" value={selectedArticleElement.width ?? "100%"} onChange={(event) => updateElementStyle("width", event.target.value)} /></div>

                      {selectedArticleElement.type === "button" && (
                        <>
                          <div className="property"><label>Button text</label><input type="text" value={selectedArticleElement.content} onChange={(event) => updateElementContent(selectedArticleElement.id, event.target.value)} /></div>
                          <div className="property"><label>Link</label><input type="text" value={selectedArticleElement.link ?? "#"} onChange={(event) => updateElementStyle("link", event.target.value)} /></div>
                        </>
                      )}

                      {selectedArticleElement.type === "columns" && (
                        <div className="property">
                          <label>Column content</label>
                          <div className="column-editor">
                            <input type="text" value={selectedArticleElement.columnContents?.[0] ?? ""} onChange={(event) => updateColumnContent(0, event.target.value)} />
                            <input type="text" value={selectedArticleElement.columnContents?.[1] ?? ""} onChange={(event) => updateColumnContent(1, event.target.value)} />
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {activeTab === "background" && (
            <div className="panel-content">
              <div className="panel-heading"><h3>Background</h3><p>Customize the space around your article.</p></div>
              <div className="property"><label>Editor background</label><div className="color-picker-row"><input type="color" value={background} onChange={(event) => setBackground(event.target.value)} /><input type="text" value={background} onChange={(event) => setBackground(event.target.value)} /></div></div>
              <div className="property"><label>Page background</label><div className="color-picker-row"><input type="color" value={pageBackground} onChange={(event) => setPageBackground(event.target.value)} /><input type="text" value={pageBackground} onChange={(event) => setPageBackground(event.target.value)} /></div></div>
              <div className="property"><label>Background image</label><input type="file" accept="image/*" onChange={(event) => event.target.files?.[0] && uploadPageBackgroundImage(event.target.files[0])} /><button type="button" className="gallery-add-button" onClick={clearPageBackgroundImage}>Remove image</button>{pageBackgroundImage ? <img className="image-preview" src={pageBackgroundImage} alt="Background preview" /> : null}</div>
              <div className="property"><label>Presets</label><div className="color-presets"><button className="preset-color white" onClick={() => setBackground("#ffffff")} /><button className="preset-color blue" onClick={() => setBackground("#edf7fb")} /><button className="preset-color green" onClick={() => setBackground("#eef8f1")} /><button className="preset-color yellow" onClick={() => setBackground("#fff8e8")} /><button className="preset-color pink" onClick={() => setBackground("#fff0f5")} /><button className="preset-color purple" onClick={() => setBackground("#f4f0fb")} /></div></div>
            </div>
          )}

          {activeTab === "layout" && (
            <div className="panel-content">
              <div className="panel-heading"><h3>Layout</h3><p>Control the size and spacing of your article.</p></div>
              <div className="property"><label>Page size</label><select value={pageWidth} onChange={(event) => setPageWidth(event.target.value)}><option value="700">Compact</option><option value="800">A4</option><option value="850">Magazine</option><option value="950">Wide</option></select></div>
              <div className="property"><label>Page width</label><div className="range-value"><span>{pageWidth}px</span></div><input type="range" min="650" max="1000" value={pageWidth} onChange={(event) => setPageWidth(event.target.value)} /></div>
              <div className="property"><label>Page radius</label><input type="range" min="0" max="25" value={pageRadius} onChange={(event) => setPageRadius(event.target.value)} /></div>
              <div className="property"><label>Page shadow</label><div className="toggle-row"><span>Show page shadow</span><button className={pageShadow ? "toggle active" : "toggle"} onClick={() => setPageShadow(!pageShadow)}><span /></button></div></div>
            </div>
          )}

          {activeTab === "article" && (
            <div className="panel-content">
              <div className="panel-heading"><h3>Article</h3><p>Manage information about your publication.</p></div>
              <div className="property"><label>Title</label><input type="text" value={articleTitle} onChange={(event) => updateTitleContent(event.target.value)} /></div>
              <div className="property">
                <label>Category</label>
                <select value={articleMeta.category} onChange={(e) => setArticleMeta((m) => ({ ...m, category: e.target.value }))}>
                  <option>School Events</option><option>Announcements</option><option>News</option><option>Organization</option><option>Features</option>
                </select>
              </div>
              <div className="property"><label>Author</label><input type="text" placeholder="Author name" value={articleMeta.author} onChange={(e) => setArticleMeta((m) => ({ ...m, author: e.target.value }))} /></div>
              <div className="property">
                <label>Status</label>
                <select value={articleMeta.status} onChange={(e) => setArticleMeta((m) => ({ ...m, status: e.target.value as "draft" | "published" }))}>
                  <option value="draft">Draft</option><option value="published">Published</option>
                </select>
              </div>
              <div className="property"><label>Description</label><textarea placeholder="Write a short description..." rows={5} value={articleMeta.description} onChange={(e) => setArticleMeta((m) => ({ ...m, description: e.target.value }))} /></div>
            </div>
          )}
        </aside>
      </main>

      {/* ── Preview overlay ─────────────────────────────── */}
      {previewOpen && (
        <div className="preview-overlay">
          <div className="preview-window">
            <header className="preview-header">
              <div className="preview-header-left">
                <button className="close-preview" onClick={() => setPreviewOpen(false)}>←</button>
                <div><strong>Article Preview</strong><small>Reader view</small></div>
              </div>
              <div className="preview-controls">
                <button className={previewMode === "desktop" ? "preview-device active" : "preview-device"} onClick={() => setPreviewMode("desktop")}>Desktop</button>
                <button className={previewMode === "tablet" ? "preview-device active" : "preview-device"} onClick={() => setPreviewMode("tablet")}>Tablet</button>
                <button className={previewMode === "mobile" ? "preview-device active" : "preview-device"} onClick={() => setPreviewMode("mobile")}>Mobile</button>
              </div>
              <button className="primary-button" onClick={() => setPreviewOpen(false)}>Back to Editor</button>
            </header>

            {/* ── Sticky reader header inside preview ── */}
            <div className="reader-header">
              <div className="reader-header-inner">
                <img src="/BITS_BLUE_LOGO.png" alt="BITS Logo" className="reader-header-logo-img" />
                <span className="reader-header-name">Bedan Information Technology Society</span>
              </div>
            </div>

            <div className={`preview-stage ${previewMode}`} style={{ background, backgroundImage: pageBackgroundImage ? `url(${pageBackgroundImage})` : undefined, backgroundSize: "cover", backgroundPosition: "center", backgroundAttachment: "fixed" }}>
              <article className="preview-article" style={{ background: pageBackground, width: `${previewMode === "desktop" ? pageWidth : previewMode === "tablet" ? "720" : "390"}px`, borderRadius: `${pageRadius}px`, boxShadow: pageShadow ? "0 18px 45px rgba(52, 91, 111, 0.10), 0 3px 10px rgba(52, 91, 111, 0.05)" : "none" }}>
                <div className="blank-article">
                  {elements.map((element) => <div key={element.id}>{renderElement(element, true)}</div>)}
                </div>
              </article>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

