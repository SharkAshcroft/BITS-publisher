import { useEffect, useRef, useState, type CSSProperties } from "react";
import "./App.css";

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

function App() {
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
  const [elements, setElements] = useState<ArticleElement[]>([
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
  ]);
  const [selectedElement, setSelectedElement] = useState<number | null>(1);
  const [draggedElement, setDraggedElement] = useState<number | null>(null);
  const [dragOverElement, setDragOverElement] = useState<number | null>(null);
  const dragFromHandle = useRef(false);
  const historyRef = useRef<EditorSnapshot[]>([]);
  const historyIndexRef = useRef(-1);
  const richTextDraftRef = useRef<Record<number, string>>({});

  const selectedArticleElement = elements.find((element) => element.id === selectedElement) ?? null;

  const captureSnapshot = (): EditorSnapshot => ({
    elements,
    articleTitle,
    background,
    pageBackground,
    pageBackgroundImage,
    pageWidth,
    pageShadow,
    pageRadius,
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

  const recordHistory = () => {
    const snapshot = captureSnapshot();
    const nextHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
    nextHistory.push(snapshot);
    historyRef.current = nextHistory;
    historyIndexRef.current = nextHistory.length - 1;
  };

  const undo = () => {
    if (historyIndexRef.current > 0) {
      historyIndexRef.current -= 1;
      const snapshot = historyRef.current[historyIndexRef.current];
      applySnapshot(snapshot);
    }
  };

  const redo = () => {
    if (historyIndexRef.current < historyRef.current.length - 1) {
      historyIndexRef.current += 1;
      const snapshot = historyRef.current[historyIndexRef.current];
      applySnapshot(snapshot);
    }
  };

  const addElement = (type: ArticleElement["type"]) => {
    recordHistory();
    const newElement: ArticleElement = {
      id: Date.now(),
      type,
      content:
        type === "title"
          ? articleTitle
          : type === "heading"
            ? "New Heading"
            : type === "text"
              ? "Start writing your article here..."
              : type === "quote"
                ? "Add an important quote here..."
                : type === "button"
                  ? "Learn More"
                  : type === "image"
                    ? "Image Placeholder"
                    : type === "gallery"
                      ? "Gallery Placeholder"
                      : type === "columns"
                        ? "Column content"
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
    setElements((current) => current.map((element) => (element.type === "title" ? { ...element, content: value } : element)));
  };

  const updateElementContent = (id: number, value: string) => {
    recordHistory();
    setElements((current) => {
      const next = current.map((element) => (element.id === id ? { ...element, content: value } : element));
      const targetElement = next.find((element) => element.id === id);
      if (targetElement?.type === "title") {
        updateTitleContent(value);
      }
      return next;
    });
  };

  const isRichTextElement = (type: ArticleElement["type"]) => ["title", "heading", "text", "quote"].includes(type);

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
    setElements((current) => current.map((element) => (element.id === selectedElement ? { ...element, [property]: value } : element)));
  };

  const deleteElement = (id: number) => {
    recordHistory();
    setElements((current) => current.filter((element) => element.id !== id));
    if (selectedElement === id) {
      setSelectedElement(null);
    }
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
    if (draggedElement !== null && draggedElement !== id) {
      setDragOverElement(id);
    }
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
  }, [draggedElement, dragOverElement]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) {
          redo();
        } else {
          undo();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const readFileAsDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Unable to read file"));
    reader.readAsDataURL(file);
  });

  const uploadImage = async (file: File) => {
    const dataUrl = await readFileAsDataUrl(file);
    if (selectedElement) {
      recordHistory();
      setElements((current) => current.map((element) => (element.id === selectedElement ? { ...element, imageUrl: dataUrl } : element)));
    }
  };

  const uploadPageBackgroundImage = async (file: File) => {
    const dataUrl = await readFileAsDataUrl(file);
    recordHistory();
    setPageBackgroundImage(dataUrl);
  };

  const clearPageBackgroundImage = () => {
    recordHistory();
    setPageBackgroundImage("");
  };

  const addGalleryImage = async (file: File) => {
    if (!selectedArticleElement || selectedArticleElement.type !== "gallery") return;
    const dataUrl = await readFileAsDataUrl(file);
    recordHistory();
    setElements((current) => current.map((element) => (element.id === selectedArticleElement.id ? { ...element, galleryImages: [...(element.galleryImages ?? []), dataUrl] } : element)));
  };

  const updateGalleryImage = async (index: number, file: File) => {
    if (!selectedArticleElement || selectedArticleElement.type !== "gallery") return;
    const dataUrl = await readFileAsDataUrl(file);
    recordHistory();
    setElements((current) => current.map((element) => {
      if (element.id !== selectedArticleElement.id) return element;
      const nextImages = [...(element.galleryImages ?? [])];
      nextImages[index] = dataUrl;
      return { ...element, galleryImages: nextImages };
    }));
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
      return isPreview ? <h1 style={baseStyle} dangerouslySetInnerHTML={{ __html: element.content }} /> : <div id={`rich-text-${element.id}`} contentEditable suppressContentEditableWarning className="article-title-input" style={{ ...baseStyle, minHeight: "1.4em", cursor: "text" }} onInput={handleEditableInput} onBlur={handleEditableBlur} dangerouslySetInnerHTML={{ __html: element.content }} />;
    }

    if (element.type === "heading") {
      return isPreview ? <h2 style={baseStyle} dangerouslySetInnerHTML={{ __html: element.content }} /> : <div id={`rich-text-${element.id}`} contentEditable suppressContentEditableWarning className="article-title-input" style={{ ...baseStyle, minHeight: "1.4em", cursor: "text" }} onInput={handleEditableInput} onBlur={handleEditableBlur} dangerouslySetInnerHTML={{ __html: element.content }} />;
    }

    if (element.type === "text") {
      return isPreview ? <p style={baseStyle} dangerouslySetInnerHTML={{ __html: element.content }} /> : <div id={`rich-text-${element.id}`} contentEditable suppressContentEditableWarning className="article-body-input" style={{ ...baseStyle, minHeight: "1.4em", cursor: "text" }} onInput={handleEditableInput} onBlur={handleEditableBlur} dangerouslySetInnerHTML={{ __html: element.content }} />;
    }

    if (element.type === "quote") {
      return isPreview ? <blockquote style={baseStyle} dangerouslySetInnerHTML={{ __html: element.content }} /> : <div id={`rich-text-${element.id}`} contentEditable suppressContentEditableWarning style={{ ...baseStyle, minHeight: "1.4em", cursor: "text" }} onInput={handleEditableInput} onBlur={handleEditableBlur} dangerouslySetInnerHTML={{ __html: element.content }} />;
    }

    if (element.type === "divider") {
      return <hr />;
    }

    if (element.type === "button") {
      return (
        <a href={element.link || "#"} style={{ ...baseStyle, textDecoration: "none", display: "inline-block" }}>
          <button className="article-button" type="button">{element.content}</button>
        </a>
      );
    }

    if (element.type === "image") {
      if (element.imageUrl) {
        return <img src={element.imageUrl} alt={element.content} style={{ ...baseStyle, maxWidth: "100%", objectFit: "cover", minHeight: 280 }} />;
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
              {image ? <img src={image} alt={`Gallery ${index + 1}`} style={{ width: "100%", height: 140, objectFit: "cover" }} /> : <div style={{ minHeight: 140, display: "flex", alignItems: "center", justifyContent: "center", color: "#7c98a8" }}>Image {index + 1}</div>}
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

  return (
    <div className="app" style={{ background }}>
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">B</div>
          <div>School Publication Studio</div>
        </div>

        <div className="topbar-actions">
          <button className="secondary-button" onClick={() => setPreviewOpen(true)}>Preview</button>
          <button className="secondary-button">Save</button>
          <button className="primary-button">Publish</button>
        </div>
      </header>

      <main className="workspace">
        <aside className="sidebar left-sidebar">
          <div className="sidebar-section">
            <div className="section-title">Elements</div>
            <button className="element-button" onClick={() => addElement("heading")}> <span className="element-icon">T</span><span>Heading</span></button>
            <button className="element-button" onClick={() => addElement("text")}> <span className="element-icon">¶</span><span>Text</span></button>
            <button className="element-button" onClick={() => addElement("image")}> <span className="element-icon">▣</span><span>Image</span></button>
            <button className="element-button" onClick={() => addElement("gallery")}> <span className="element-icon">▦</span><span>Gallery</span></button>
            <button className="element-button" onClick={() => addElement("quote")}> <span className="element-icon">❝</span><span>Quote</span></button>
            <button className="element-button" onClick={() => addElement("divider")}> <span className="element-icon">—</span><span>Divider</span></button>
            <button className="element-button" onClick={() => addElement("button")}> <span className="element-icon">□</span><span>Button</span></button>
            <button className="element-button" onClick={() => addElement("columns")}> <span className="element-icon">▥</span><span>Columns</span></button>
          </div>

          <div className="sidebar-section">
            <div className="section-title">Templates</div>
            <button className="template-button"><div className="template-preview event-template"><span /><span /><span /></div><strong>Event</strong><small>Announcements & events</small></button>
            <button className="template-button"><div className="template-preview newsletter-template"><span /><span /><span /><span /></div><strong>Newsletter</strong><small>Multi-story publication</small></button>
            <button className="template-button"><div className="template-preview announcement-template"><span /><span /></div><strong>Announcement</strong><small>Short school notices</small></button>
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

        <section className="canvas-area">
          <div className="canvas-toolbar">
            <div className="canvas-toolbar-left">
              <span className="toolbar-label">Article</span>
              <span className="toolbar-divider" />
              <button className="toolbar-button">−</button>
              <span className="zoom-value">100%</span>
              <button className="toolbar-button">+</button>
            </div>
            <div className="canvas-toolbar-right">
              <button className="toolbar-button" onClick={() => setPreviewOpen(true)}>Preview</button>
              <span className="canvas-status">Saved locally</span>
            </div>
          </div>

          <div className="canvas-scroll" style={{ background, backgroundImage: pageBackgroundImage ? `url(${pageBackgroundImage})` : undefined, backgroundSize: "cover", backgroundPosition: "center", backgroundAttachment: "fixed" }}>
            <article className="article-canvas" style={{ maxWidth: `${pageWidth}px`, backgroundColor: pageBackground, borderRadius: `${pageRadius}px`, boxShadow: pageShadow ? "0 18px 45px rgba(52, 91, 111, 0.10), 0 3px 10px rgba(52, 91, 111, 0.05)" : "none" }}>
              {elements.map((element) => renderEditorElement(element))}
            </article>
          </div>
        </section>

        <aside className="sidebar right-sidebar">
          <div className="panel-tabs">
            <button className={activeTab === "design" ? "panel-tab active" : "panel-tab"} onClick={() => setActiveTab("design")}>Design</button>
            <button className={activeTab === "background" ? "panel-tab active" : "panel-tab"} onClick={() => setActiveTab("background")}>Background</button>
            <button className={activeTab === "layout" ? "panel-tab active" : "panel-tab"} onClick={() => setActiveTab("layout")}>Layout</button>
            <button className={activeTab === "article" ? "panel-tab active" : "panel-tab"} onClick={() => setActiveTab("article")}>Article</button>
          </div>

          {activeTab === "design" && (
            <div className="panel-content">
              <div className="panel-heading">
                <h3>Design</h3>
                <p>Customize the selected element.</p>
              </div>

              {!selectedArticleElement ? (
                <div className="layout-card"><div><strong>No element selected</strong><small>Click an element in your article to edit it.</small></div></div>
              ) : (
                <>
                  <div className="layout-card">
                    <div className="layout-card-icon">{selectedArticleElement.type === "heading" ? "T" : selectedArticleElement.type === "text" ? "¶" : selectedArticleElement.type === "quote" ? "❝" : selectedArticleElement.type === "image" ? "▣" : selectedArticleElement.type === "gallery" ? "▦" : selectedArticleElement.type === "button" ? "□" : selectedArticleElement.type === "divider" ? "—" : "▥"}</div>
                    <div><strong>{selectedArticleElement.type.charAt(0).toUpperCase() + selectedArticleElement.type.slice(1)}</strong><small>Selected element</small></div>
                  </div>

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

                  <div className="property">
                    <label>Font</label>
                    <select value={selectedArticleElement.fontFamily} onChange={(event) => updateElementStyle("fontFamily", event.target.value)}>
                      <option>Inter</option>
                      <option>Arial</option>
                      <option>Georgia</option>
                      <option>Times New Roman</option>
                      <option>Verdana</option>
                    </select>
                  </div>

                  <div className="property">
                    <label>Font size</label>
                    <div className="inline-number-control">
                      <button type="button" onClick={() => updateElementStyle("fontSize", Math.max(8, (selectedArticleElement.fontSize ?? 15) - 1))}>−</button>
                      <input type="number" min="8" max="96" value={selectedArticleElement.fontSize} onChange={(event) => updateElementStyle("fontSize", Number(event.target.value))} />
                      <button type="button" onClick={() => updateElementStyle("fontSize", Math.min(96, (selectedArticleElement.fontSize ?? 15) + 1))}>+</button>
                    </div>
                    <input type="range" min="8" max="96" value={selectedArticleElement.fontSize} onChange={(event) => updateElementStyle("fontSize", Number(event.target.value))} />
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

                  <div className="property">
                    <label>Margin</label>
                    <div className="slider-stack">
                      <div className="slider-row"><span>Top</span><input type="range" min="0" max="80" value={selectedArticleElement.marginTop ?? 0} onChange={(event) => updateElementStyle("marginTop", Number(event.target.value))} /><strong>{selectedArticleElement.marginTop ?? 0}px</strong></div>
                      <div className="slider-row"><span>Bottom</span><input type="range" min="0" max="80" value={selectedArticleElement.marginBottom ?? 0} onChange={(event) => updateElementStyle("marginBottom", Number(event.target.value))} /><strong>{selectedArticleElement.marginBottom ?? 0}px</strong></div>
                      <div className="slider-row"><span>Left</span><input type="range" min="0" max="80" value={selectedArticleElement.marginLeft ?? 0} onChange={(event) => updateElementStyle("marginLeft", Number(event.target.value))} /><strong>{selectedArticleElement.marginLeft ?? 0}px</strong></div>
                      <div className="slider-row"><span>Right</span><input type="range" min="0" max="80" value={selectedArticleElement.marginRight ?? 0} onChange={(event) => updateElementStyle("marginRight", Number(event.target.value))} /><strong>{selectedArticleElement.marginRight ?? 0}px</strong></div>
                    </div>
                  </div>

                  <div className="property">
                    <label>Padding</label>
                    <div className="slider-stack">
                      <div className="slider-row"><span>Top</span><input type="range" min="0" max="80" value={selectedArticleElement.paddingTop ?? 0} onChange={(event) => updateElementStyle("paddingTop", Number(event.target.value))} /><strong>{selectedArticleElement.paddingTop ?? 0}px</strong></div>
                      <div className="slider-row"><span>Bottom</span><input type="range" min="0" max="80" value={selectedArticleElement.paddingBottom ?? 0} onChange={(event) => updateElementStyle("paddingBottom", Number(event.target.value))} /><strong>{selectedArticleElement.paddingBottom ?? 0}px</strong></div>
                      <div className="slider-row"><span>Left</span><input type="range" min="0" max="80" value={selectedArticleElement.paddingLeft ?? 0} onChange={(event) => updateElementStyle("paddingLeft", Number(event.target.value))} /><strong>{selectedArticleElement.paddingLeft ?? 0}px</strong></div>
                      <div className="slider-row"><span>Right</span><input type="range" min="0" max="80" value={selectedArticleElement.paddingRight ?? 0} onChange={(event) => updateElementStyle("paddingRight", Number(event.target.value))} /><strong>{selectedArticleElement.paddingRight ?? 0}px</strong></div>
                    </div>
                  </div>

                  <div className="property">
                    <label>Background</label>
                    <div className="color-picker-row">
                      <input type="color" value={selectedArticleElement.backgroundColor ?? "#ffffff"} onChange={(event) => updateElementStyle("backgroundColor", event.target.value)} />
                      <input type="text" value={selectedArticleElement.backgroundColor ?? "#ffffff"} onChange={(event) => updateElementStyle("backgroundColor", event.target.value)} />
                    </div>
                  </div>

                  <div className="property">
                    <label>Border</label>
                    <div className="property-row">
                      <input type="number" value={selectedArticleElement.borderWidth ?? 0} onChange={(event) => updateElementStyle("borderWidth", Number(event.target.value))} />
                      <input type="text" value={selectedArticleElement.borderColor ?? "#dce8ee"} onChange={(event) => updateElementStyle("borderColor", event.target.value)} />
                    </div>
                    <input type="range" min="0" max="25" value={selectedArticleElement.borderRadius ?? 0} onChange={(event) => updateElementStyle("borderRadius", Number(event.target.value))} />
                  </div>

                  <div className="property">
                    <label>Width</label>
                    <input type="text" value={selectedArticleElement.width ?? "100%"} onChange={(event) => updateElementStyle("width", event.target.value)} />
                  </div>

                  {selectedArticleElement.type === "image" && (
                    <div className="property">
                      <label>Image upload</label>
                      <input type="file" accept="image/*" onChange={(event) => event.target.files?.[0] && uploadImage(event.target.files[0])} />
                      {selectedArticleElement.imageUrl && <img className="image-preview" src={selectedArticleElement.imageUrl} alt="Selected" />}
                    </div>
                  )}

                  {selectedArticleElement.type === "gallery" && (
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
                  )}

                  {selectedArticleElement.type === "button" && (
                    <>
                      <div className="property">
                        <label>Button text</label>
                        <input type="text" value={selectedArticleElement.content} onChange={(event) => updateElementContent(selectedArticleElement.id, event.target.value)} />
                      </div>
                      <div className="property">
                        <label>Link</label>
                        <input type="text" value={selectedArticleElement.link ?? "#"} onChange={(event) => updateElementStyle("link", event.target.value)} />
                      </div>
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
              <div className="property"><label>Category</label><select defaultValue="School Events"><option>School Events</option><option>Announcements</option><option>News</option><option>Organization</option><option>Features</option></select></div>
              <div className="property"><label>Author</label><input type="text" placeholder="Author name" /></div>
              <div className="property"><label>Publication date</label><input type="date" /></div>
              <div className="property"><label>Description</label><textarea placeholder="Write a short description..." rows={5} /></div>
            </div>
          )}
        </aside>
      </main>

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
            <div className={`preview-stage ${previewMode}`} style={{ background }}>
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

export default App;
