import { useRef, useState } from "react";
import { BriefcaseBusiness, ChevronDown, Menu, Moon, Sun, X } from "lucide-react";

export function Select({ label, value, onChange, children, icon: Icon }) {
  return (
    <label className="select">
      {Icon && <Icon size={17} />}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <ChevronDown size={15} />
    </label>
  );
}

export function ModeSelect({ mode, changeMode }) {
  return (
    <Select label="Portfolio" icon={BriefcaseBusiness} value={mode} onChange={changeMode}>
      <option value="demo">Demo Portfolio</option>
      <option value="personal">My Portfolio</option>
    </Select>
  );
}

export default function Navigation({ pages, page, mode, changeMode, dark, changeTheme }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef(null);
  function dismiss() {
    if (!open) return;
    setOpen(false);
    toggle.current?.focus();
  }
  return (
    <header className="site-header" onKeyDown={(e) => e.key === "Escape" && dismiss()}>
      <div className="wrap mast">
        <a className="brand" href="#overview" onClick={() => setOpen(false)}>
          <img src="/mark.svg" width="34" height="34" alt="" />
          Dividend Tracker
        </a>
        <nav aria-label="Main" id="main-nav" className={open ? "expanded" : ""}>
          {Object.entries(pages).map(([key, name]) => (
            <a key={key} href={"#" + key} aria-current={page === key ? "page" : undefined} onClick={dismiss}>
              {name}
            </a>
          ))}
        </nav>
        <div className="head-actions">
          <button
            className="icon-btn"
            aria-label={dark ? "Use light mode" : "Use dark mode"}
            onClick={() => changeTheme(!dark)}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <ModeSelect mode={mode} changeMode={changeMode} />
          <button
            ref={toggle}
            className="icon-btn menu-btn"
            aria-expanded={open}
            aria-controls="main-nav"
            aria-label="Navigation"
            onClick={() => {
              setOpen(!open);
              if (!open) requestAnimationFrame(() => document.querySelector("#main-nav a")?.focus());
            }}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}
