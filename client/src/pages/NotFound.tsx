import { ReceiptText, Home } from "lucide-react";
import { useLocation } from "wouter";

/**
 * 404 în identitatea BonAI („Bonul viu”): hârtie caldă, card-bon cu margine
 * zimțată, română, fără șablonul implicit al generatorului (înlocuit la Lot 1).
 * Stilurile sunt locale și folosesc tokenii --bonai-* / --cf-* cu valori de
 * rezervă, ca pagina să arate în brand chiar dacă foaia mare întârzie.
 */
export default function NotFound() {
  const [, setLocation] = useLocation();

  return (
    <div
      style={{
        minHeight: "100svh",
        width: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px 16px",
        background: "var(--cf-bg, var(--bonai-paper, #f6f5f1))",
        color: "var(--cf-ink, var(--bonai-ink, #17181c))",
        fontFamily: "var(--bonai-font-body, Inter, system-ui, sans-serif)",
      }}
    >
      <div
        role="alert"
        style={{
          width: "100%",
          maxWidth: 420,
          background: "var(--cf-surface, var(--bonai-surface, #ffffff))",
          border: "1px solid var(--cf-line, var(--bonai-line, #e3e1d9))",
          borderRadius: "var(--bonai-radius-hero, 24px)",
          boxShadow: "var(--bonai-shadow-card, 0 1px 2px rgba(23,24,28,.05), 0 8px 24px -16px rgba(23,24,28,.18))",
          padding: "28px 24px 24px",
          textAlign: "center",
          // Marginea de jos zimțată, ca hârtia ruptă de pe bon.
          maskImage: "linear-gradient(#000 0 0)",
        }}
      >
        <div
          aria-hidden="true"
          style={{
            width: 56,
            height: 56,
            margin: "0 auto 16px",
            display: "grid",
            placeItems: "center",
            borderRadius: "var(--bonai-radius-card, 16px)",
            background: "var(--cf-surface-alt, #f1f5f2)",
            color: "var(--cf-primary, var(--bonai-primary, #143c36))",
          }}
        >
          <ReceiptText size={28} strokeWidth={1.8} />
        </div>
        <p
          style={{
            margin: "0 0 6px",
            fontSize: "var(--bonai-text-micro, 12px)",
            fontWeight: 600,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "var(--cf-muted, var(--bonai-muted, #5d6068))",
          }}
        >
          404
        </p>
        <h1
          style={{
            margin: "0 0 10px",
            fontFamily: "var(--bonai-font-display, 'Space Grotesk', Inter, sans-serif)",
            fontSize: "var(--bonai-text-title, 22px)",
            lineHeight: 1.25,
            fontWeight: 600,
          }}
        >
          Pagina asta nu e pe niciun bon.
        </h1>
        <p
          style={{
            margin: "0 0 22px",
            fontSize: "var(--bonai-text-body, 15px)",
            lineHeight: 1.55,
            color: "var(--cf-muted, var(--bonai-muted, #5d6068))",
          }}
        >
          Linkul poate fi vechi sau scris greșit. Banii și bonurile tale sunt la locul lor, în aplicație.
        </p>
        <button
          type="button"
          onClick={() => setLocation("/")}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            minHeight: "var(--bf-hit, 44px)",
            padding: "10px 20px",
            border: 0,
            borderRadius: "var(--bonai-radius-pill, 999px)",
            background: "var(--cf-primary, var(--bonai-primary, #143c36))",
            color: "var(--cf-on-forest, var(--bonai-primary-on, #ffffff))",
            fontFamily: "inherit",
            fontSize: "var(--bonai-text-body, 15px)",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          <Home size={18} aria-hidden="true" />
          Înapoi la Astăzi
        </button>
      </div>
    </div>
  );
}
