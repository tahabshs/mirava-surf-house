import { Component, lazy, Suspense, useEffect } from "react";
import { PAGES, pageTitle } from "../shared/pages.js";
import App from "./App.jsx";
import { useT } from "./i18n/index.jsx";
import { site } from "./lib/site.js";
import { Tide, useRoute } from "./router.jsx";

const Pages = lazy(() => import("./pages/Pages.jsx"));
const Admin = lazy(() => import("./admin/Admin.jsx"));

/** A chunk that fails to load (new version online, lost network) offers a reload instead of a blank page. */
class Rescue extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.error(error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="grid min-h-screen place-items-center bg-ink p-8 text-center">
        <div>
          <img src="/assets/mark.webp" alt="Mirava Surfhouse" className="mx-auto w-48" />
          <button type="button" onClick={() => window.location.reload()} className="btn mt-8 text-ink">{this.props.label}</button>
        </div>
      </div>
    );
  }
}

export default function Root() {
  const { page } = useRoute();
  const { lang, t } = useT();
  useEffect(() => {
    document.title = page === "admin" ? "Mirava back office" : pageTitle(page ?? "", lang);
    document.querySelector('meta[name="description"]')?.setAttribute("content", PAGES[page || ""]?.[lang][1] || "");
  }, [page, lang]);
  useEffect(() => {
    if (site.online && page !== null && page !== "admin")
      fetch("/api/visit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: window.location.pathname }), keepalive: true }).catch(() => {});
  }, [page]);
  return (
    <Rescue key={page} label={t.report.retry}>
      <Suspense fallback={<div className="min-h-screen bg-ink" />}>
        {page === "" ? <App /> : page === "admin" ? <Admin /> : <Pages page={page} />}
      </Suspense>
      <Tide />
    </Rescue>
  );
}
