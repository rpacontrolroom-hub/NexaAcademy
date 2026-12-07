// Legacy JSX markup is intentionally retained verbatim while domain rules are typed in MVC services.
// @ts-nocheck
import { fecharAoClicarFora } from "@/lib/overlay";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { timeAgo, initials, mascaraHoras, minutosParaHoras, youtubeId, formatSeconds } from "@/lib/format";
import { buscarDuracaoYoutube } from "@/lib/youtube-duracao";
import { useAuth } from "@/hooks/use-auth";
import {
  keys, usePerfil, useCategorias, useTreinamentos, useMatriculas, useFavoritos, useTrilhas,
  useMeuResumo, useMeusCertificados, useUsuarios, useAdminResumo, usePerfisConteudo,
  useHorasMensais, useTopTreinamentos, useQuizzesAdmin,
} from "@/hooks/use-academy";
import * as repo from "@/data/academy-repository";
import { academyController } from "@/controllers/academy-controller";
import { CORPORATE_EMAIL_DOMAIN } from "@/services/user-service";
import { MINIMUM_CERTIFICATE_SCORE, isCertificateEligible } from "@/services/certificate-service";
import { theme as palette } from "@/styles/theme";
import CourseDetailView from "@/views/academy/components/CourseDetailView";
import LessonDetailView from "@/views/academy/components/LessonDetailView";
import LessonMaterialsEditor from "@/views/academy/components/LessonMaterialsEditor";
import { useTema } from "@/hooks/use-tema";
import NotificationBell from "@/views/academy/components/NotificationBell";
import AdminSetPasswordModal from "@/views/academy/components/AdminSetPasswordModal";
import ForcePasswordChange from "@/views/academy/components/ForcePasswordChange";
import AdminCertificatesView from "@/views/academy/components/AdminCertificatesView";
import AdminTrilhasView from "@/views/academy/components/AdminTrilhasView";
import AdminPerfisView from "@/views/academy/components/AdminPerfisView";
import AdminQuizzesView from "@/views/academy/components/AdminQuizzesView";
import { PeixeIcone } from "@/views/academy/components/FishLoader";
import RequiredMark from "@/components/RequiredMark";
import CertificatePreviewModal from "@/views/academy/components/CertificatePreviewModal";
import {
  LayoutDashboard, GraduationCap, Map, FileText, Award, Sparkles,
  User, Settings, Search, ChevronDown, ChevronRight, Play, Clock, Flame, Camera, Trash2, KeyRound,
  CheckCircle2, Lock, Star, X, Send, BookOpen, Code2, Workflow,
  Database, Network, Cpu, ShieldCheck, Users, Layers, Video,
  HelpCircle, ClipboardCheck, ScrollText, Shield, ArrowLeft, TrendingUp,
  PlusCircle, Folder, LogOut, MoreHorizontal, ImagePlus, Moon, Sun, LayoutGrid, Heart, Cog, Bookmark, ArrowRight, ArrowUp, ArrowDown
} from "lucide-react";

const css = `

  html, body { background: ${palette.bgBase}; min-height: 100%; }

  .nexa-root {
    font-family: 'Inter', sans-serif;
    background: radial-gradient(circle at 15% 0%, rgba(110,63,217,0.10), transparent 40%),
                radial-gradient(circle at 85% 100%, rgba(45,212,232,0.07), transparent 45%),
                ${palette.bgBase};
    color: ${palette.textPrimary};
    min-height: 100vh;
    height: 100vh;
    display: flex;
    width: 100%;
    overflow: hidden;
    position: relative;
  }
  .nexa-root * { box-sizing: border-box; }
  .nexa-heading { font-family: 'Space Grotesk', sans-serif; letter-spacing: -0.01em; }
  .nexa-scroll::-webkit-scrollbar { width: 6px; height:6px; }
  .nexa-scroll::-webkit-scrollbar-thumb { background: rgba(148,163,205,0.2); border-radius: 4px; }

  /* Sidebar */
  .nexa-sidebar {
    width: 232px;
    flex-shrink: 0;
    background: ${palette.bgPanel};
    border-right: 1px solid ${palette.border};
    display: flex;
    flex-direction: column;
    padding: 22px 14px;
  }
  .nexa-logo {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 8px 18px 8px;
  }
  .nexa-logo-mark {
    width: 30px; height: 30px;
    border-radius: 8px;
    display:flex; align-items:center; justify-content:center;
    flex-shrink:0;
    overflow:hidden;
  }
  .nexa-sidebar .nexa-logo-mark {
    width:36px; height:36px; background:#2f2f2f;
  }
  .nexa-sidebar .nexa-logo-mark img {
    width:100%; height:100%; object-fit:cover; display:block;
  }
  .nexa-logo-text { font-size: 15px; font-weight: 700; line-height:1.1; }
  .nexa-logo-sub { font-size: 10px; color: ${palette.textFaint}; letter-spacing: 0.12em; }

  .nexa-navgroup { display:flex; flex-direction:column; gap:2px; margin-bottom: 14px; }
  .nexa-navscroll { flex:1; overflow-y:auto; padding-right:2px; }
  .nexa-navlabel { font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; color: ${palette.textFaint}; padding: 10px 12px 6px; }
  .nexa-navitem {
    display:flex; align-items:center; gap:10px;
    padding: 9px 12px; border-radius: 9px;
    font-size: 13.5px; font-weight: 500; color: ${palette.textMuted};
    cursor:pointer; border: 1px solid transparent;
    transition: all .15s ease;
  }
  .nexa-navitem:hover { background: rgba(148,163,205,0.06); color: ${palette.textPrimary}; }
  .nexa-navitem.active {
    background: linear-gradient(90deg, rgba(45,212,232,0.12), rgba(110,63,217,0.10));
    color: #fff; border-color: rgba(45,212,232,0.25);
  }
  .nexa-navitem.active svg { color: ${palette.cyan}; }
  .nexa-navitem.adminactive {
    background: linear-gradient(90deg, rgba(242,199,68,0.14), rgba(155,107,255,0.10));
    color: #fff; border-color: rgba(242,199,68,0.3);
  }
  .nexa-navitem.adminactive svg { color: ${palette.amber}; }

  .nexa-sidebar-footer {
    border-top: 1px solid ${palette.border};
    padding-top: 12px;
    display:flex; flex-direction:column; gap:10px;
  }
  .nexa-avatar {
    width: 32px; height:32px; border-radius:50%;
    background: linear-gradient(135deg, ${palette.purple}, ${palette.blue});
    display:flex; align-items:center; justify-content:center;
    font-size: 12px; font-weight:700; flex-shrink:0; overflow:hidden;
  }
  .nexa-avatar img { width:100%; height:100%; object-fit:cover; border-radius:50%; }
  .nexa-mode-switch {
    display:flex; align-items:center; justify-content:center; gap:7px;
    font-size: 12px; font-weight:600; padding: 8px 10px; border-radius:9px;
    cursor:pointer; border: 1px solid;
  }

  /* Main */
  .nexa-main { flex:1; display:flex; flex-direction:column; min-width:0; }
  .nexa-topbar {
    display:flex; align-items:center; justify-content:space-between;
    padding: 18px 28px; border-bottom: 1px solid ${palette.border};
    flex-shrink:0;
  }
  .nexa-search {
    display:flex; align-items:center; gap:5px;
    background: ${palette.bgCard}; border:1px solid ${palette.border};
    border-radius: 8px; padding: 5px 10px; width: 260px;
    color: ${palette.textFaint}; font-size: 12px;
  }
  .nexa-topbar-icons { display:flex; align-items:center; gap:14px; }
  .nexa-profile-menu-wrap { position:relative; }
  .nexa-avatar-button { cursor:pointer; padding:0; font-family:inherit; transition:background .15s ease, border-color .15s ease; }
  .nexa-avatar-button:hover, .nexa-avatar-button[aria-expanded="true"] { background:#eee; border-color:#bdbdbd; }
  .nexa-profile-menu-backdrop { position:fixed; inset:0; z-index:58; background:transparent; }
  .nexa-profile-menu {
    position:absolute; top:calc(100% + 10px); right:0; z-index:59; width:190px; padding:6px;
    background:#fff; border:1px solid #dedede; border-radius:10px; box-shadow:0 16px 38px rgba(0,0,0,.14);
  }
  .nexa-profile-menu button {
    width:100%; min-height:39px; display:flex; align-items:center; gap:10px; padding:0 11px;
    border:0; border-radius:7px; background:transparent; color:#222; font:500 12.5px Inter,sans-serif;
    text-align:left; cursor:pointer;
  }
  .nexa-profile-menu button:hover { background:#f3f3f3; }
  .nexa-profile-menu button:last-child { color:#a52f3b; }
  .nexa-favorite-cover {
    width:54px; height:36px; flex-shrink:0; overflow:hidden; border:1px solid #e2e2e2; border-radius:7px;
    display:flex; align-items:center; justify-content:center;
  }
  .nexa-favorite-cover img { width:100%; height:100%; display:block; object-fit:cover; }
  .nexa-iconbtn {
    width:34px; height:34px; border-radius:9px;
    display:flex; align-items:center; justify-content:center;
    background: ${palette.bgCard}; border:1px solid ${palette.border};
    color: ${palette.textMuted}; cursor:pointer; position:relative;
  }
  .nexa-dot { position:absolute; top:6px; right:6px; width:6px; height:6px; border-radius:50%; background:${palette.cyan}; box-shadow:0 0 6px ${palette.cyan}; }

  .nexa-content { flex:1; overflow-y:auto; padding: 28px 28px 60px; }

  /* Cards generic */
  .nexa-card {
    background: ${palette.bgCard};
    border: 1px solid ${palette.border};
    border-radius: 14px;
    transition: all .2s ease;
  }
  .nexa-card.hoverable:hover {
    background: ${palette.bgCardHover};
    border-color: ${palette.borderStrong};
    transform: translateY(-2px);
  }

  /* Hero continue card */
  .nexa-hero {
    position:relative; overflow:hidden;
    border-radius: 18px;
    padding: 26px 28px;
    background: linear-gradient(120deg, #0D1640 0%, #131A3A 45%, #1B1240 100%);
    border: 1px solid rgba(155,107,255,0.18);
  }
  .nexa-hero::before {
    content:""; position:absolute; top:-60px; right:-60px;
    width:220px; height:220px; border-radius:50%;
    background: radial-gradient(circle, rgba(45,212,232,0.25), transparent 70%);
  }
  .nexa-progress-track { background: rgba(148,163,205,0.15); border-radius: 999px; height:6px; overflow:hidden; }
  .nexa-progress-fill { height:100%; border-radius:999px; background: linear-gradient(90deg, ${palette.cyan}, ${palette.purple}); }

  .nexa-btn-primary {
    display:inline-flex; align-items:center; gap:8px;
    background: linear-gradient(120deg, ${palette.cyan}, ${palette.blue});
    color: #051026; font-weight:700; font-size:13px;
    padding: 10px 18px; border-radius: 10px; border:none; cursor:pointer;
    box-shadow: 0 4px 18px rgba(45,212,232,0.25);
  }
  .nexa-btn-ghost {
    display:inline-flex; align-items:center; gap:7px;
    background: transparent; color:${palette.textPrimary}; font-weight:600; font-size:12.5px;
    padding: 9px 14px; border-radius: 10px; border:1px solid ${palette.border}; cursor:pointer;
  }

  .nexa-stat { padding: 16px 18px; display:flex; flex-direction:column; gap:8px; }
  .nexa-stat-icon { width:34px; height:34px; border-radius:9px; display:flex; align-items:center; justify-content:center; }

  .nexa-grid-4 { display:grid; grid-template-columns: repeat(4, 1fr); gap:14px; }
  .nexa-grid-3 { display:grid; grid-template-columns: repeat(3, 1fr); gap:16px; }
  .nexa-grid-2col { display:grid; grid-template-columns: 2fr 1fr; gap:20px; }

  .nexa-section-title { font-size:15px; font-weight:600; font-family:'Space Grotesk',sans-serif; }
  .nexa-see-all { font-size:12px; color:${palette.cyan}; display:flex; align-items:center; gap:3px; cursor:pointer; }

  /* Course card */
  .nexa-course-cover {
    height: auto; aspect-ratio: 16 / 9; border-radius: 12px 12px 0 0;
    display:flex; align-items:center; justify-content:center;
    position:relative; overflow:hidden;
  }
  .nexa-course-cover-image { width:100%; height:100%; object-fit:cover; object-position:center; display:block; }
  .nexa-badge {
    font-size:10px; font-weight:600; padding: 3px 8px; border-radius:6px;
    background: rgba(255,255,255,0.08); color:${palette.textPrimary};
    backdrop-filter: blur(4px);
  }
  .nexa-course-body { padding: 13px 14px 14px; }

  /* Trilha timeline */
  .nexa-trilha-track { display:flex; align-items:flex-start; padding: 8px 4px 4px; overflow-x:auto; }
  .nexa-trilha-node { display:flex; flex-direction:column; align-items:center; gap:8px; min-width: 96px; position:relative; }
  .nexa-trilha-circle {
    width: 32px; height:32px; border-radius:50%;
    display:flex; align-items:center; justify-content:center;
    font-size:12px; font-weight:700; border:1.5px solid;
    position:relative; z-index:2; flex:0 0 32px;
    box-shadow:none;
  }
  .nexa-trilha-line { position:absolute; top:15px; left:50%; height:2px; width:100%; z-index:1; }
  .nexa-trilha-label { font-size: 11px; text-align:center; color:${palette.textMuted}; max-width:90px; line-height:1.3; }

  .nexa-trilha-overview-card {
    padding: 18px; cursor:pointer; position:relative; overflow:hidden;
  }
  .nexa-trilha-empty { display:flex; align-items:center; gap:16px; flex-wrap:wrap; padding:20px 22px; }
  .nexa-trilha-empty > svg { flex-shrink:0; color:#777; }
  .nexa-trilha-done-badge { display:inline-flex; align-items:center; gap:5px; padding:3px 9px; border-radius:999px; background:#e7f4ec; color:#2d7147; font-size:11px; font-weight:700; letter-spacing:0; text-transform:none; }
  .nexa-trilha-done-button { display:inline-flex; align-items:center; gap:7px; flex-shrink:0; padding:11px 20px; border-radius:6px; background:#2d7147; color:#fff; font-size:13px; font-weight:600; }
  .nexa-trilha-card-button { width:100%; justify-content:center; margin-top:14px; }
  .nexa-trilha-cover { display:block; width:calc(100% + 36px); max-width:none; height:auto; aspect-ratio:16/9; margin:-18px -18px 14px; object-fit:cover; background:#f1f1f1; }

  /* Right column items */
  .nexa-side-item { display:flex; gap:10px; padding: 10px; border-radius:10px; align-items:flex-start; }
  .nexa-side-item:hover { background: rgba(148,163,205,0.06); }



  .nexa-pill {
    font-size:12px; padding: 6px 13px; border-radius:999px; cursor:pointer;
    border:1px solid #dcdcdc; color:#444; background:#fff; white-space:nowrap;
    transition:background .15s ease,border-color .15s ease,color .15s ease;
  }
  .nexa-pill:hover { background:#f3f3f3; border-color:#c9c9c9; color:#111; }
  .nexa-pill.active {
    background:#111; border-color:#111; color:#fff;
  }
  .nexa-pill-fav { display:inline-flex; align-items:center; gap:5px; }
  .nexa-fav-button {
    position:absolute; top:8px; right:8px; width:30px; height:30px; display:flex; align-items:center; justify-content:center;
    padding:0; border:1px solid rgba(0,0,0,.08); border-radius:50%; background:rgba(255,255,255,.92); color:#555; cursor:pointer;
    transition:transform .15s ease, color .15s ease;
  }
  .nexa-fav-button:hover { transform:scale(1.08); color:#111; }
  .nexa-fav-button.active { color:#111; }

  /* Admin table */
  .nexa-table { width:100%; border-collapse: collapse; font-size: 12.5px; }
  .nexa-table th {
    text-align:left; color:${palette.textFaint}; font-weight:600; font-size:11px;
    text-transform:uppercase; letter-spacing:0.05em; padding: 0 12px 10px; border-bottom:1px solid ${palette.border};
  }
  .nexa-table td { padding: 11px 12px; border-bottom: 1px solid rgba(148,163,205,0.07); color:${palette.textPrimary}; }
  .nexa-table tr:last-child td { border-bottom:none; }
  .nexa-status-dot { width:7px; height:7px; border-radius:50%; display:inline-block; margin-right:6px; }
  .nexa-label { display:block; margin-bottom:6px; color:#3f3f3f; font-size:11.5px; font-weight:600; }
  .nexa-input {
    width:100%; min-height:38px; padding:8px 10px; border:1px solid #d8d8d8; border-radius:7px;
    outline:none; background:#fff; color:#111; font:400 12.5px Inter,sans-serif;
  }
  .nexa-input:focus { border-color:#111; box-shadow:0 0 0 2px rgba(17,17,17,.08); }
  .admin-certificate-form { display:grid; grid-template-columns:1fr 1fr; gap:14px; }

  .nexa-bar-wrap { display:flex; align-items:flex-end; gap:10px; height:120px; padding: 0 4px; }
  .nexa-bar { flex:1; border-radius: 6px 6px 0 0; background: linear-gradient(180deg, ${palette.cyan}, ${palette.purpleDeep}); position:relative; }
  .nexa-bar-label { text-align:center; font-size:10.5px; color:${palette.textFaint}; margin-top:8px; }

  /* Dashboard claro — referência visual Nexa Academy */
  .nexa-root {
    background: #f8f8f8;
  }
  .nexa-sidebar {
    width: 254px;
    padding: 26px 16px 20px;
    background: #fff;
    border-right-color: #e5e5e5;
  }
  .nexa-logo { padding: 0 14px 24px; gap: 14px; }
  .nexa-sidebar .nexa-logo-mark { width: 48px; height: 48px; background: transparent; border-radius: 0; }
  .nexa-sidebar .nexa-logo-mark img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center;
    transform: scale(1.18);
  }
  .nexa-logo-wordmark { display:flex; flex-direction:column; min-width:0; }
  .nexa-logo-text { font-size: 18px; letter-spacing: .22em; text-transform: uppercase; line-height:1; }
  .nexa-logo-academy { margin-top:5px; font-size:10px; font-weight:700; letter-spacing:.28em; text-transform:uppercase; line-height:1; }
  .nexa-logo-sub { margin-top: 6px; color: #555; font-size: 9px; letter-spacing: .08em; }
  .nexa-navlabel { padding: 18px 14px 8px; font-size: 11px; color: #777; }
  .nexa-navitem { min-height: 46px; padding: 12px 16px; border-radius: 9px; color: #4d4d4d; font-size: 14px; gap: 14px; }
  .nexa-navitem:hover { background: #f4f4f4; color: #111; }
  .nexa-navitem.active, .nexa-navitem.adminactive {
    color: #111; background: #f1f1f1; border-color: transparent; font-weight: 600;
  }
  .nexa-navitem.active svg, .nexa-navitem.adminactive svg { color: #111; }
  .nexa-navchevron { margin-left: auto; transition: transform .15s ease; }
  .nexa-navsubitem { min-height: 38px; padding: 8px 16px 8px 44px; font-size: 13px; }
  .nexa-sidebar-footer { border: 0; gap: 18px; }
  .nexa-mode-switch { color: #111 !important; background: #fff !important; border-color: #ddd !important; min-height: 48px; }
  .nexa-avatar { color: #111; background: #f7f7f7; border: 1px solid #d7d7d7; }
  .nexa-topbar { min-height: 94px; padding: 18px 32px 16px 40px; border-bottom-color: #e9e9e9; background: rgba(248,248,248,.92); }
  .nexa-search { width: min(526px, 52vw); height: 58px; padding: 0 22px; gap: 16px; border-radius: 12px; background: #fff; border-color: #e1e1e1; color: #666; font-size: 14px; }
  .nexa-topbar-icons { gap: 22px; }
  .nexa-content { padding: 28px 32px 48px 40px; }
  .nexa-card { background: #fff; border-color: #e3e3e3; border-radius: 12px; box-shadow: 0 5px 18px rgba(0,0,0,.025); }
  .nexa-hero {
    min-height: 264px; padding: 28px 34px; border-radius: 13px; color: #111;
    background: #fff; background-image:none;
    border-color: #e2e2e2; box-shadow: 0 5px 18px rgba(0,0,0,.025);
  }
  .nexa-hero::before { display: none; }
  .nexa-badge { border: 1px solid #dadada; color: #111 !important; background: #fff !important; }
  .nexa-progress-track { background: #dedede; height: 4px; }
  .nexa-progress-fill { background: #111; }
  .nexa-btn-primary { background: #111; color: #fff; border-radius: 6px; box-shadow: none; padding: 11px 20px; }
  .nexa-dashboard-side { display: grid; grid-template-rows: 94px 1fr; gap: 14px; }
  .nexa-dashboard-stats .nexa-stat { flex-direction: row; align-items: center; gap: 18px; padding: 20px; }
  .nexa-dashboard-stats .nexa-stat-icon { background: #f5f5f5 !important; color: #111 !important; border: 1px solid #ededed; }
  .nexa-dashboard-course-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }
  .nexa-dashboard-course { min-height: 136px; padding: 16px 18px; display: flex; flex-direction: column; justify-content: space-between; }
  .nexa-dashboard-course-top { display: flex; justify-content: space-between; align-items: center; }
  .nexa-dashboard-course-link { width: 30px; height: 30px; border: 1px solid #ddd; border-radius: 50%; display: flex; align-items: center; justify-content: center; }
  .nexa-notification-row { display: flex; align-items: center; gap: 12px; padding: 10px 12px; }
  .nexa-notification-icon { width: 34px; height: 34px; border-radius: 7px; background: #f5f5f5; display: flex; align-items: center; justify-content: center; }
  .nexa-see-all { color: #111; }

  /* Overlay dos formulários administrativos */
  .nexa-certificate-overlay {
    position:fixed !important; inset:0 !important; z-index:60;
    padding:24px; background:rgba(17,17,17,.38) !important;
    backdrop-filter:blur(3px);
  }
  @media (max-width:560px) {
    .nexa-certificate-overlay { padding:12px; }
    .admin-certificate-form { grid-template-columns:1fr; }
  }
  @media (max-width: 1050px) {
    .nexa-sidebar { width: 210px; }
    .nexa-grid-2col { grid-template-columns: 1fr; }
    .nexa-dashboard-side { grid-template-columns: 1fr 1fr; grid-template-rows: auto; }
    .nexa-dashboard-course-grid { grid-template-columns: 1fr 1fr; }
  }
  @media (max-width: 760px) {
    /* Celular: o menu lateral vira uma barra de abas fixa embaixo. */
    .nexa-root { height: auto; min-height: 100vh; overflow: visible; }
    .nexa-sidebar {
      position: fixed; left: 0; right: 0; bottom: 0; z-index: 60; width: auto; height: auto;
      flex-direction: row; align-items: stretch; padding: 6px 6px calc(6px + env(safe-area-inset-bottom));
      border-right: 0; border-top: 1px solid ${palette.border};
    }
    .nexa-logo, .nexa-navlabel, .nexa-navchevron, .nexa-sidebar-footer, .nexa-navsubitem { display: none; }
    .nexa-navscroll { flex: 1; overflow: visible; padding: 0; }
    .nexa-navgroup { display: flex; flex-direction: row; justify-content: space-around; gap: 2px; margin: 0; }
    .nexa-navitem {
      flex: 1 1 0; min-width: 0; flex-direction: column; justify-content: center; gap: 4px; margin: 0;
      padding: 7px 2px; font-size: 10.5px; line-height: 1.1; text-align: center;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .nexa-navitem svg { width: 19px; height: 19px; flex: none; }
    .nexa-main { min-width: 0; padding-bottom: calc(74px + env(safe-area-inset-bottom)); }
    .nexa-topbar { padding: 14px 18px; min-height: 76px; }
    .nexa-search { width: calc(100% - 76px); height: 48px; }
    .nexa-content { padding: 24px 18px 40px; }
    .nexa-grid-4, .nexa-dashboard-course-grid, .nexa-dashboard-side { grid-template-columns: 1fr; }
  }

  /* Impressão do certificado em PDF (via "Salvar como PDF" do navegador) */
  @media print {
    body * { visibility: hidden !important; }
    .certificate-overlay, .certificate-dialog, .certificate-pages,
    .certificate-sheet, .certificate-sheet * { visibility: visible !important; }
    .certificate-overlay { position:absolute !important; inset:0 !important; padding:0 !important; background:none !important; }
    .certificate-dialog { width:100% !important; max-height:none !important; overflow:visible !important; }
    .certificate-pages { gap:0 !important; }
    .certificate-sheet {
      position:relative !important; width:100vw !important; height:100vh !important; margin:0 !important;
      max-width: none !important; aspect-ratio: auto !important;
      border-radius: 0 !important; box-shadow: none !important; border: none !important;
      break-after:page; page-break-after:always;
    }
    .certificate-sheet:last-child { break-after:auto; page-break-after:auto; }
    .nexa-no-print, .certificate-actions { display: none !important; }
    @page { size: A4 landscape; margin: 0; }
  }
`;

/* ---------------- Nav configs ---------------- */
const userNavItems = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "treinamentos", label: "Treinamentos", icon: GraduationCap },
  { key: "trilhas", label: "Trilhas", icon: Map },
  { key: "certificados", label: "Certificados", icon: Award },
];

const adminNavItems = [
  { key: "admin-dashboard", label: "Dashboard", icon: LayoutDashboard },
  {
    key: "admin-usuarios", label: "Usuários", icon: Users,
    children: [{ key: "admin-perfis", label: "Perfis de conteúdo", icon: Layers }],
  },
  {
    key: "admin-treinamentos", label: "Treinamentos", icon: GraduationCap,
    children: [
      { key: "admin-trilhas", label: "Trilhas", icon: Map },
      { key: "admin-quizzes", label: "Quizzes", icon: HelpCircle },
      { key: "admin-provas", label: "Provas finais", icon: ClipboardCheck },
    ],
  },
  { key: "admin-certificados", label: "Certificados", icon: Award },
];
const adminNavFlat = adminNavItems.flatMap((item) => [item, ...(item.children ?? [])]);
// Painel do professor: só os próprios treinamentos e os quizzes/provas deles.
const professorNavItems = [
  {
    key: "admin-treinamentos", label: "Meus treinamentos", icon: GraduationCap,
    children: [
      { key: "admin-quizzes", label: "Quizzes", icon: HelpCircle },
      { key: "admin-provas", label: "Provas finais", icon: ClipboardCheck },
    ],
  },
];
const professorNavFlat = professorNavItems.flatMap((item) => [item, ...(item.children ?? [])]);

/* ---------------- Ícones dos treinamentos (coluna treinamentos.icone) ---------------- */
const iconMap = { Workflow, Database, Code2, Network, Cpu, ShieldCheck, BookOpen };

/* ---------------- Reusable components ---------------- */
function AvatarConteudo({ nome, foto }) {
  return foto ? <img src={foto} alt="" /> : initials(nome);
}

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <div className="nexa-card nexa-stat">
      <div className="nexa-stat-icon" style={{ background: `${color}1A`, color }}>
        <Icon size={17} />
      </div>
      <div>
        <div style={{ fontSize: 22, fontWeight: 700, fontFamily: "'Space Grotesk',sans-serif" }}>{value}</div>
        <div style={{ fontSize: 12, color: palette.textMuted }}>{label}</div>
      </div>
    </div>
  );
}

function iconeCategoria(nome: string) {
  const n = nome.toLocaleLowerCase("pt-BR");
  if (n === "todos") return LayoutGrid;
  if (n.includes("automa")) return Cog;
  if (n.includes("process")) return Workflow;
  if (n.includes("inteligên") || n.includes("inteligen") || n === "ia") return Sparkles;
  if (n.includes("cultura") || n.includes("pessoa") || n.includes("lider")) return Users;
  return Folder;
}

function CourseCard({ c, onOpen, isFavorite = false, onToggleFavorite = null }) {
  const Icon = c.icon;
  return (
    <div className="nexa-card hoverable" style={{ overflow: "hidden", cursor: "pointer" }} onClick={onOpen}>
      <div className="nexa-course-cover" style={{ background: c.cover ? "#e5e5e5" : `linear-gradient(135deg, ${c.grad[0]}, ${c.grad[1]})` }}>
        {c.cover ? <img className="nexa-course-cover-image" src={c.cover} alt={`Capa do curso ${c.title}`} /> : <Icon size={30} color="rgba(255,255,255,0.9)" />}
        {!c.cover && <div className="nexa-badge-nivel" style={{ position: "absolute", top: 8, left: 8 }}><span className="nexa-badge">{c.level}</span></div>}
        <span className="nexa-badge nexa-badge-status">{c.progress === 100 ? "Concluído" : c.progress > 0 ? "Em andamento" : "Novo"}</span>
        <span className="nexa-card-seta"><ArrowRight size={18} /></span>
        {c.progress === 100 && <div style={{ position: "absolute", top: 8, right: onToggleFavorite ? 46 : 8 }}><CheckCircle2 size={18} color="#fff" /></div>}
        {onToggleFavorite && (
          <button
            type="button"
            className={`nexa-fav-button ${isFavorite ? "active" : ""}`}
            onClick={(e) => { e.stopPropagation(); onToggleFavorite(); }}
            aria-pressed={isFavorite}
            aria-label={isFavorite ? `Remover "${c.title}" dos favoritos` : `Adicionar "${c.title}" aos favoritos`}
            title={isFavorite ? "Remover dos favoritos" : "Adicionar aos favoritos"}
          >
            <Star className="nexa-fav-star" size={15} fill={isFavorite ? "currentColor" : "none"} />
            <Bookmark className="nexa-fav-bookmark" size={15} fill={isFavorite ? "currentColor" : "none"} />
          </button>
        )}
      </div>
      <div className="nexa-course-body">
        <div style={{ fontSize: 11, color: palette.cyan, fontWeight: 600, marginBottom: 4 }}>{c.cat}</div>
        <div style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 8, fontFamily: "'Space Grotesk',sans-serif" }}>{c.title}</div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: c.progress > 0 ? 8 : 0 }}>
          <span style={{ fontSize: 11.5, color: palette.textFaint, display: "flex", alignItems: "center", gap: 4 }}><Clock size={12} /> {c.dur}</span>
          {c.progress > 0 && c.progress < 100 && <span style={{ fontSize: 11, color: palette.textMuted }}>{c.progress}%</span>}
        </div>
        {c.progress > 0 && <div className="nexa-progress-track"><div className="nexa-progress-fill" style={{ width: `${c.progress}%` }} /></div>}
      </div>
    </div>
  );
}

function TrilhaTimeline({ steps }) {
  return (
    <div className="nexa-trilha-track nexa-scroll">
      {steps.map((step, i) => {
        const isDone = step.status === "done";
        const isCurrent = step.status === "current";
        return (
          <div key={i} className="nexa-trilha-node">
            {i < steps.length - 1 && (
              <div className="nexa-trilha-line" style={{ background: isDone ? "#2d7147" : "#dedede" }} />
            )}
            <div
              className="nexa-trilha-circle"
              style={{
                borderColor: isDone ? "#2d7147" : isCurrent ? "#111" : "#999",
                color: isDone ? "#fff" : isCurrent ? "#fff" : "#777",
                background: isDone ? "#2d7147" : isCurrent ? "#111" : "#fff",
                boxShadow: "none",
              }}
            >
              {isDone ? <CheckCircle2 size={17} /> : isCurrent ? i + 1 : <Lock size={13} />}
            </div>
            <span className="nexa-trilha-label">{step.label}</span>
          </div>
        );
      })}
    </div>
  );
}

function AdminPlaceholder({ title, icon: Icon }) {
  return (
    <div className="nexa-card" style={{ padding: "60px 24px", textAlign: "center" }}>
      <Icon size={26} color={palette.textFaint} style={{ marginBottom: 12 }} />
      <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>{title}</div>
      <div style={{ fontSize: 12.5, color: palette.textMuted }}>Tela administrativa de {title.toLowerCase()} — a detalhar na próxima etapa.</div>
    </div>
  );
}

function EmptyCoursesState({ onShowAll, showAllAction }) {
  return (
    <div className="nexa-card" style={{ minHeight: 340, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "42px 24px", textAlign: "center" }}>
      <svg width="132" height="112" viewBox="0 0 132 112" role="img" aria-label="Robô quebrado" style={{ marginBottom: 18 }}>
        <g transform="rotate(-5 65 54)">
          <path d="M65 15V7M65 7l9-4" fill="none" stroke="#777" strokeWidth="3" strokeLinecap="round" />
          <rect x="21" y="18" width="88" height="61" rx="17" fill="#f2f2f2" stroke="#222" strokeWidth="3" />
          <path d="M21 40h-9v19h9M109 40h8v10" fill="none" stroke="#222" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="47" cy="46" r="7" fill="#222" />
          <path d="m79 39 13 13m0-13L79 52" stroke="#222" strokeWidth="4" strokeLinecap="round" />
          <path d="M47 66c8-7 27-7 35 0" fill="none" stroke="#777" strokeWidth="3" strokeLinecap="round" />
          <path d="m67 19-8 16 10 8-7 18" fill="none" stroke="#999" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M43 79v13m44-13v13M37 94h55" fill="none" stroke="#222" strokeWidth="3" strokeLinecap="round" />
        </g>
        <path d="m115 59 5 4-4 5" fill="none" stroke="#777" strokeWidth="2.5" strokeLinecap="round" />
        <path d="m121 48 7-2m-4 10 6 3m-13-20 3-6" fill="none" stroke="#aaa" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <h2 className="nexa-heading" style={{ margin: 0, fontSize: 21, fontWeight: 700 }}>Ainda sem curso :(</h2>
      <p style={{ maxWidth: 420, margin: "8px 0 0", color: palette.textMuted, fontSize: 13, lineHeight: 1.6 }}>
        Não encontramos treinamentos disponíveis nesta categoria. Contate seu líder técnico para solicitar acesso ou indicar um novo curso.
      </p>
      {showAllAction && (
        <button type="button" className="nexa-btn-ghost" style={{ marginTop: 18 }} onClick={onShowAll}>Ver todos os cursos</button>
      )}
    </div>
  );
}

/* ---------------- App ---------------- */
export default function NexaAcademy() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const { tema, alternar: alternarTema } = useTema();
  // Os dois tons (escuro e claro) usam o visual Oceano: frase no menu, chips com ícone, toasts com peixinho.
  const visualOceano = tema === "oceano" || tema === "oceano-claro";
  const userId = user?.id;
  const { data: perfil, isLoading: perfilLoading } = usePerfil(userId);
  const isAdmin = perfil?.perfil === "administrador" && perfil?.status === "ativo";
  // Professor entra no painel só para criar e editar os próprios treinamentos (aprovados por um admin).
  const isProfessor = !isAdmin && perfil?.perfil === "professor" && perfil?.status === "ativo";
  const podePainel = isAdmin || isProfessor;

  const [mode, setMode] = useState("app"); // 'app' | 'admin'
  const [active, setActive] = useState("dashboard");
  const [selectedCourseId, setSelectedCourseId] = useState(null);
  const [selectedLessonId, setSelectedLessonId] = useState(null);
  // Curso cuja tela de conclusão deve abrir direto (ao terminar a última aula).
  const [conclusaoDoCurso, setConclusaoDoCurso] = useState(null);
  const [adminActive, setAdminActive] = useState("admin-dashboard");
  const [submenuAberto, setSubmenuAberto] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [catFilter, setCatFilter] = useState("Todos");
  const [busca, setBusca] = useState("");
  const [selectedTrilha, setSelectedTrilha] = useState(0);
  const [showCadastroModal, setShowCadastroModal] = useState(false);
  const [novoNome, setNovoNome] = useState("");
  const [novoEmail, setNovoEmail] = useState("");
  const [tentouEnviar, setTentouEnviar] = useState(false);
  const [enviandoCadastro, setEnviandoCadastro] = useState(false);
  const [menuUsuarioId, setMenuUsuarioId] = useState(null);
  const [senhaUsuario, setSenhaUsuario] = useState(null);

  // --- Sessão: sem login volta para a tela inicial; usuário inativo é desconectado ---
  useEffect(() => {
    if (!authLoading && !user) navigate({ to: "/" });
  }, [authLoading, user, navigate]);

  useEffect(() => {
    if (perfil?.status === "inativo") {
      toast.error("Seu acesso está inativo. Fale com o administrador da plataforma.");
      supabase.auth.signOut();
    }
  }, [perfil?.status]);

  useEffect(() => {
    if (userId) repo.registrarAcesso(userId);
  }, [userId]);

  useEffect(() => {
    if (!podePainel && mode === "admin") setMode("app");
  }, [podePainel, mode]);

  useEffect(() => {
    if (isProfessor && !professorNavFlat.some((n) => n.key === adminActive)) setAdminActive("admin-treinamentos");
  }, [isProfessor, adminActive]);

  // --- Dados ---
  const inAdmin = isAdmin && mode === "admin";
  const inPainel = podePainel && mode === "admin";
  const { data: categoriasDb = [] } = useCategorias(!!userId);
  const { data: treinamentosDb = [] } = useTreinamentos(!!userId);
  const { data: matriculas = [] } = useMatriculas(userId);
  const { data: favoritosIds = [] } = useFavoritos(userId);
  const { data: trilhasDb = [] } = useTrilhas(!!userId);
  const { data: meuResumo } = useMeuResumo(userId);
  const { data: meusTreinamentos = [] } = useMeusCertificados(userId);
  const { data: usuariosDb = [] } = useUsuarios(inAdmin);
  const { data: perfisConteudo = [] } = usePerfisConteudo(inAdmin);
  const usuariosPorPerfil = useMemo(() => {
    const total = {};
    usuariosDb.forEach((u) => { if (u.perfil_conteudo_id) total[u.perfil_conteudo_id] = (total[u.perfil_conteudo_id] ?? 0) + 1; });
    return total;
  }, [usuariosDb]);
  const { data: adminResumo } = useAdminResumo(inAdmin);
  const { data: horasMensais = [] } = useHorasMensais(inAdmin);
  const { data: topCourses = [] } = useTopTreinamentos(inAdmin);

  const progressoPorTreinamento = useMemo(() => new globalThis.Map(matriculas.map((m) => [m.treinamento_id, m])), [matriculas]);
  const adminTrainings = useMemo(
    () => treinamentosDb.map((t) => ({ ...t, icon: iconMap[t.icone] ?? BookOpen, progress: Math.round(progressoPorTreinamento.get(t.id)?.progresso ?? 0) })),
    [treinamentosDb, progressoPorTreinamento],
  );
  const courses = useMemo(() => adminTrainings.filter((t) => t.status === "ativo" && t.aprovacao === "aprovado"), [adminTrainings]);
  // Painel: o admin gerencia todos; o professor, só os que ele criou.
  const painelTrainings = useMemo(() => (isAdmin ? adminTrainings : adminTrainings.filter((t) => t.createdBy === userId)), [isAdmin, adminTrainings, userId]);
  const aguardandoAprovacao = painelTrainings.filter((t) => t.aprovacao === "em_analise").length;
  // Catálogo dos alunos: `courses` (ativos) menos os marcados como não listados, que seguem acessíveis por matrícula/trilha.
  const catalogo = useMemo(() => courses.filter((t) => !t.naoListado), [courses]);
  // Só aparecem no filtro as categorias que têm algum treinamento no catálogo.
  const categories = useMemo(() => ["Todos", ...categoriasDb.map((c) => c.nome).filter((nome) => catalogo.some((t) => t.cat === nome))], [categoriasDb, catalogo]);
  // O RLS remove as etapas de treinamentos fora do perfil do aluno; trilha que ficou sem etapa não aparece.
  const trilhas = useMemo(() => repo.montarTrilhas(trilhasDb.filter((t) => t.etapas.length > 0), matriculas, (cor) => palette[cor] ?? cor ?? palette.cyan), [trilhasDb, matriculas]);
  const trilhaAtual = trilhas[Math.min(selectedTrilha, trilhas.length - 1)];
  // Dashboard: trilha iniciada (algum treinamento dela com matrícula) e ainda não concluída,
  // escolhendo a de atividade mais recente.
  const trilhaEmAndamento = useMemo(() => {
    const matriculaPorTreino = new globalThis.Map(matriculas.map((m) => [m.treinamento_id, m]));
    let escolhida = null;
    let maisRecente = "";
    trilhas.forEach((trilha, indice) => {
      if (trilha.progress >= 100) return;
      const atividades = trilha.etapas.map((e) => matriculaPorTreino.get(e.treinamento_id)?.updated_at).filter(Boolean).sort();
      const ultima = atividades[atividades.length - 1];
      if (ultima && ultima > maisRecente) {
        maisRecente = ultima;
        escolhida = { trilha, indice };
      }
    });
    return escolhida;
  }, [trilhas, matriculas]);
  const favoritos = useMemo(() => favoritosIds.map((id) => courses.find((c) => c.id === id)).filter(Boolean), [favoritosIds, courses]);
  const adminUsers = usuariosDb.map((u) => ({
    id: u.id,
    name: u.nome,
    email: u.email,
    perfil: u.perfil === "administrador" ? "Administrador" : u.perfil === "professor" ? "Professor" : "Usuário",
    perfilDb: u.perfil,
    perfilConteudoId: u.perfil_conteudo_id ?? "",
    status: u.status,
    acesso: timeAgo(u.ultimo_acesso),
    foto: u.avatar_url,
  }));
  const maxHoras = Math.max(1, ...horasMensais.map((m) => m.horas));
  const monthlyHours = horasMensais.map((m) => ({ mes: m.mes, v: (m.horas / maxHoras) * 100, horas: m.horas }));
  const variacaoMensal = (() => {
    const [anterior, atual] = horasMensais.slice(-2).map((m) => m.horas);
    if (!anterior) return null;
    return Math.round(((atual - anterior) / anterior) * 100);
  })();
  const maxAcessos = Math.max(1, ...topCourses.map((c) => c.acessos));

  // Dashboard do usuário: treinamento em andamento mais recente e sugestão
  const emAndamento = matriculas
    .filter((m) => m.progresso < 100)
    .map((m) => ({ matricula: m, curso: courses.find((c) => c.id === m.treinamento_id) }))
    .filter((x) => x.curso);
  const continuar = emAndamento[0] ?? null;

  function invalidar(...chaves) {
    chaves.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
  }

  async function executar(acao, mensagemSucesso) {
    try {
      await acao();
      if (mensagemSucesso) toast.success(mensagemSucesso);
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
      return false;
    }
  }

  // --- Admin: cadastro de usuário (convite por e-mail) ---
  const DOMINIO_PERMITIDO = CORPORATE_EMAIL_DOMAIN;
  const { validEmail: emailValido, canSubmit: podeEnviar } = academyController.validateUserRegistration(novoNome, novoEmail);

  function resetCadastro() {
    setNovoNome("");
    setNovoEmail("");
    setTentouEnviar(false);
    setShowCadastroModal(false);
  }

  async function cadastrarUsuario() {
    setTentouEnviar(true);
    if (!podeEnviar || enviandoCadastro) return;
    setEnviandoCadastro(true);
    const ok = await executar(() => repo.convidarUsuario(novoNome, novoEmail), `Convite enviado para ${novoEmail.trim()}`);
    setEnviandoCadastro(false);
    if (ok) {
      resetCadastro();
      invalidar(keys.usuarios, keys.adminResumo, keys.logs);
    }
  }

  async function alterarUsuario(u, patch, permitirProprio = false) {
    setMenuUsuarioId(null);
    if (u.id === userId && !permitirProprio) return toast.error("Você não pode alterar o seu próprio perfil ou status.");
    const ok = await executar(() => repo.atualizarUsuario(u.id, patch), "Usuário atualizado");
    if (ok) invalidar(keys.usuarios, keys.adminResumo);
  }

  // --- Admin: Treinamentos ---
  const gradPresets = [
    ["#3D6BFF", "#2DD4E8"], ["#9B6BFF", "#3D6BFF"], ["#2DD4E8", "#6E3FD9"],
    ["#3D6BFF", "#9B6BFF"], ["#2DD4E8", "#3D6BFF"], ["#9B6BFF", "#2DD4E8"],
  ];
  const [showTreinamentoModal, setShowTreinamentoModal] = useState(false);
  const [editandoTreinoIdx, setEditandoTreinoIdx] = useState(null);
  // Quizzes do treinamento em edição, para os itens do tipo quiz.
  const { data: quizzesAdmin = [] } = useQuizzesAdmin(inPainel);
  const treinoEmEdicaoId = editandoTreinoIdx !== null ? painelTrainings[editandoTreinoIdx]?.id : null;
  const quizzesDoTreino = treinoEmEdicaoId ? quizzesAdmin.filter((q) => q.treinamento_id === treinoEmEdicaoId) : [];
  const [menuTreinoIdx, setMenuTreinoIdx] = useState(null);
  const [salvandoTreino, setSalvandoTreino] = useState(false);
  const novoItem = () => ({ tipo: "video", titulo: "", url: "", texto: "", materiais: [], quizId: "" });
  const treinoInicial = {
    title: "", cat: "", level: "Básico", dur: "", durManual: false, desc: "", capa: "", naoListado: false,
    modulos: [{ titulo: "Módulo 1", imagem: "", itens: [novoItem()] }],
  };
  const [novoTreino, setNovoTreino] = useState(treinoInicial);
  const [novaCategoria, setNovaCategoria] = useState("");
  const [tentouSalvarTreino, setTentouSalvarTreino] = useState(false);
  // Duração do treinamento: editável. Enquanto o admin não digitar, sugere a soma dos vídeos (quando todos foram medidos);
  // depois que ele digita (ou ao editar um treinamento já salvo), vale o valor informado.
  const [medicaoVideo, setMedicaoVideo] = useState({});
  const tentadosDuracao = useRef(new Set());
  const itensVideo = novoTreino.modulos.flatMap((m) => m.itens).filter((i) => i.tipo === "video");
  const duracaoAutoMin = itensVideo.length > 0 && itensVideo.every((i) => (i.duracaoSegundos || 0) > 0)
    ? Math.max(1, Math.round(itensVideo.reduce((s, i) => s + i.duracaoSegundos, 0) / 60))
    : 0;
  const duracaoEfetiva = !novoTreino.durManual && duracaoAutoMin > 0 ? minutosParaHoras(duracaoAutoMin) : novoTreino.dur;
  const duracaoSomaVideos = duracaoAutoMin > 0 ? minutosParaHoras(duracaoAutoMin) : "";
  const { validTitle: tituloTreinoValido, validDuration: duracaoTreinoValida, validModules: modulosValidos, canSave: podeSalvarTreino } = academyController.validateTrainingDraft({ ...novoTreino, dur: duracaoEfetiva });

  useEffect(() => {
    if (!showTreinamentoModal) { tentadosDuracao.current = new Set(); return; }
    for (const m of novoTreino.modulos) {
      for (const it of m.itens) {
        const yid = it.tipo === "video" ? youtubeId(it.url) : null;
        if (!yid || (it.duracaoSegundos || 0) > 0 || tentadosDuracao.current.has(yid)) continue;
        tentadosDuracao.current.add(yid);
        setMedicaoVideo((p) => ({ ...p, [yid]: "medindo" }));
        buscarDuracaoYoutube(yid).then((seg) => {
          setMedicaoVideo((p) => ({ ...p, [yid]: seg ? "ok" : "falhou" }));
          if (!seg) return;
          setNovoTreino((prev) => ({
            ...prev,
            modulos: prev.modulos.map((mm) => ({
              ...mm,
              itens: mm.itens.map((ii) => (ii.tipo === "video" && youtubeId(ii.url) === yid ? { ...ii, duracaoSegundos: seg } : ii)),
            })),
          }));
        });
      }
    }
  }, [showTreinamentoModal, novoTreino.modulos]);
  const NOVA_CATEGORIA = "__nova__";
  const criandoCategoria = novoTreino.cat === NOVA_CATEGORIA;
  const categoriaValida = !criandoCategoria || novaCategoria.trim().length >= 2;

  const tiposConteudo = [
    { value: "video", label: "Vídeo", icon: Video },
    { value: "texto", label: "Texto", icon: FileText },
    { value: "doc", label: "Documento", icon: FileText },
    { value: "quiz", label: "Quiz", icon: HelpCircle },
    // Tipo antigo: não é mais oferecido, só aparece em itens que já estavam salvos assim.
    { value: "aula", label: "Aula", icon: BookOpen, oculto: true },
  ];

  function updateModulo(mIdx, patch) {
    setNovoTreino((prev) => {
      const arr = [...prev.modulos];
      arr[mIdx] = { ...arr[mIdx], ...patch };
      return { ...prev, modulos: arr };
    });
  }
  function addModulo() {
    setNovoTreino((prev) => ({
      ...prev,
      modulos: [...prev.modulos, { titulo: `Módulo ${prev.modulos.length + 1}`, imagem: "", materiais: [], itens: [novoItem()] }],
    }));
  }
  function moverModulo(mIdx, direcao) {
    setNovoTreino((prev) => {
      const destino = mIdx + direcao;
      if (destino < 0 || destino >= prev.modulos.length) return prev;
      const arr = [...prev.modulos];
      [arr[mIdx], arr[destino]] = [arr[destino], arr[mIdx]];
      return { ...prev, modulos: arr };
    });
  }
  function moverItem(mIdx, iIdx, direcao) {
    setNovoTreino((prev) => {
      const itens = [...prev.modulos[mIdx].itens];
      const destino = iIdx + direcao;
      if (destino < 0 || destino >= itens.length) return prev;
      [itens[iIdx], itens[destino]] = [itens[destino], itens[iIdx]];
      const arr = [...prev.modulos];
      arr[mIdx] = { ...arr[mIdx], itens };
      return { ...prev, modulos: arr };
    });
  }
  function removeModulo(mIdx) {
    setNovoTreino((prev) => ({
      ...prev,
      modulos: prev.modulos.length > 1 ? prev.modulos.filter((_, i) => i !== mIdx) : prev.modulos,
    }));
  }
  function updateItem(mIdx, iIdx, patch) {
    setNovoTreino((prev) => {
      const arr = [...prev.modulos];
      const itens = [...arr[mIdx].itens];
      itens[iIdx] = { ...itens[iIdx], ...patch };
      arr[mIdx] = { ...arr[mIdx], itens };
      return { ...prev, modulos: arr };
    });
  }
  function addItem(mIdx) {
    setNovoTreino((prev) => {
      const arr = [...prev.modulos];
      arr[mIdx] = { ...arr[mIdx], itens: [...arr[mIdx].itens, novoItem()] };
      return { ...prev, modulos: arr };
    });
  }
  function removeItem(mIdx, iIdx) {
    setNovoTreino((prev) => {
      const arr = [...prev.modulos];
      const itens = arr[mIdx].itens;
      if (itens.length <= 1) return prev;
      arr[mIdx] = { ...arr[mIdx], itens: itens.filter((_, i) => i !== iIdx) };
      return { ...prev, modulos: arr };
    });
  }

  function resetTreinoModal() {
    setNovoTreino(treinoInicial);
    setNovaCategoria("");
    setTentouSalvarTreino(false);
    setShowTreinamentoModal(false);
    setEditandoTreinoIdx(null);
  }

  function abrirNovoTreino() {
    setNovoTreino(treinoInicial);
    setNovaCategoria("");
    setEditandoTreinoIdx(null);
    setTentouSalvarTreino(false);
    setShowTreinamentoModal(true);
  }

  async function editarTreinamento(idx) {
    const t = painelTrainings[idx];
    setMenuTreinoIdx(null);
    if (isProfessor && t.aprovacao === "aprovado") return toast.error("Treinamento aprovado não pode mais ser editado pelo professor. Peça a alteração a um administrador.");
    try {
      const modulos = await repo.fetchTreinamentoParaEdicao(t.id);
      setNovoTreino({
        title: t.title || "",
        cat: categoriasDb.some((c) => c.nome === t.cat) ? t.cat : "",
        level: t.level || "Básico",
        dur: minutosParaHoras(t.minutos),
        durManual: Number(t.minutos) > 0,
        desc: t.desc || "",
        naoListado: t.naoListado,
        capa: t.cover || "",
        modulos: modulos.length
          ? modulos.map((m) => ({ ...m, itens: m.itens.length ? m.itens : [novoItem()] }))
          : [{ titulo: "Módulo 1", imagem: "", itens: [novoItem()] }],
      });
      setNovaCategoria("");
      setEditandoTreinoIdx(idx);
      setTentouSalvarTreino(false);
      setShowTreinamentoModal(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  }

  async function excluirTreinamento(idx) {
    const t = painelTrainings[idx];
    if (isProfessor && t.aprovacao === "aprovado") {
      setMenuTreinoIdx(null);
      return toast.error("Treinamento aprovado não pode ser excluído pelo professor. Fale com um administrador.");
    }
    setMenuTreinoIdx(null);
    if (!window.confirm(`Excluir o treinamento "${t.title}"? Módulos, aulas, progresso dos alunos e certificados vinculados também serão removidos.`)) return;
    const ok = await executar(() => repo.excluirTreinamento(t.id, t.title), "Treinamento excluído");
    if (ok) invalidar(keys.treinamentos, keys.adminResumo, keys.logs, ["matriculas"]);
  }

  async function definirAprovacao(idx, aprovacao) {
    const t = painelTrainings[idx];
    setMenuTreinoIdx(null);
    let motivo = "";
    if (aprovacao === "recusado") {
      motivo = window.prompt(`Por que "${t.title}" vai voltar para ajustes? O professor recebe esse motivo.`) ?? "";
      if (!motivo.trim()) return toast.error("Informe o motivo para recusar.");
    }
    const ok = await executar(
      () => repo.definirAprovacaoTreinamento(t.id, t.title, aprovacao, motivo),
      aprovacao === "aprovado" ? "Treinamento aprovado e liberado para os alunos" : "Treinamento devolvido ao professor",
    );
    if (ok) invalidar(keys.treinamentos, keys.logs);
  }

  async function salvarTreinamento() {
    setTentouSalvarTreino(true);
    if (!podeSalvarTreino || !categoriaValida || salvandoTreino) return;
    const existente = editandoTreinoIdx !== null ? painelTrainings[editandoTreinoIdx] : null;
    const draft = { ...novoTreino, dur: duracaoEfetiva, modulos: academyController.sanitizeModules(novoTreino.modulos) };
    setSalvandoTreino(true);
    const ok = await executar(
      async () => {
        const categoriaId = criandoCategoria
          ? await repo.obterOuCriarCategoria(novaCategoria)
          : categoriasDb.find((c) => c.nome === novoTreino.cat)?.id ?? null;
        await repo.salvarTreinamento(draft, categoriaId, existente?.id);
      },
      isProfessor ? "Treinamento enviado para aprovação de um administrador" : existente ? "Treinamento atualizado" : "Treinamento cadastrado",
    );
    setSalvandoTreino(false);
    if (ok) {
      invalidar(keys.treinamentos, keys.categorias, keys.adminResumo, keys.logs, ["conteudo"], ["aula"], ["quizzes"], ["materiais-treinamento"]);
      resetTreinoModal();
    }
  }

  // --- Perfil do usuário ---
  const [perfilNome, setPerfilNome] = useState("");
  const perfilEmail = perfil?.email ?? user?.email ?? "";
  const primeiroNome = academyController.getFirstName(perfil?.nome ?? "");
  const [perfilCargo, setPerfilCargo] = useState("");
  const [perfilSalvo, setPerfilSalvo] = useState(false);
  const fotoInputRef = useRef(null);
  const [enviandoFoto, setEnviandoFoto] = useState(false);

  async function trocarFoto(file) {
    if (fotoInputRef.current) fotoInputRef.current.value = "";
    if (file === undefined) return;
    if (file && !file.type.startsWith("image/")) return toast.error("A foto precisa ser uma imagem (PNG, JPG ou WEBP).");
    if (file && file.size > 5 * 1024 * 1024) return toast.error("A foto pode ter no máximo 5 MB.");
    setEnviandoFoto(true);
    const ok = await executar(() => repo.atualizarMinhaFoto(userId, file), file ? "Foto atualizada! Você está bem na foto do cardume." : "Foto removida.");
    setEnviandoFoto(false);
    if (ok) invalidar(keys.perfil(userId), keys.usuarios);
  }

  useEffect(() => {
    if (!perfil) return;
    setPerfilNome(perfil.nome ?? "");
    setPerfilCargo(perfil.cargo ?? "");
  }, [perfil?.id, perfil?.nome, perfil?.cargo]);

  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmarSenha, setConfirmarSenha] = useState("");
  const [tentouSalvarSenha, setTentouSalvarSenha] = useState(false);
  const [senhaSalva, setSenhaSalva] = useState(false);

  const { isStrongEnough: novaSenhaValida, passwordsMatch: senhasConferem, canSave: podeSalvarSenha } = academyController.validatePasswordChange(senhaAtual, novaSenha, confirmarSenha);

  async function salvarPerfil() {
    if (perfilNome.trim().length < 2) return toast.error("Informe seu nome completo.");
    const ok = await executar(() => repo.atualizarMeuPerfil(userId, { nome: perfilNome, cargo: perfilCargo }));
    if (ok) {
      setPerfilSalvo(true);
      invalidar(keys.perfil(userId), keys.usuarios);
    }
  }

  async function salvarSenha() {
    setTentouSalvarSenha(true);
    if (!podeSalvarSenha) return;
    const ok = await executar(() => repo.alterarSenha(perfilEmail, senhaAtual, novaSenha));
    if (ok) {
      setSenhaSalva(true);
      setSenhaAtual("");
      setNovaSenha("");
      setConfirmarSenha("");
      setTentouSalvarSenha(false);
      setTimeout(() => setSenhaSalva(false), 2500);
    }
  }

  // --- Certificados: regra de emissão (treinamento concluído + aproveitamento >= nota mínima) ---
  const APROVEITAMENTO_MINIMO = MINIMUM_CERTIFICATE_SCORE;
  const [certificadoPreview, setCertificadoPreview] = useState(null);
  const [certificadoAmostra, setCertificadoAmostra] = useState(false);
  async function emitirCertificado(idx) {
    const item = meusTreinamentos[idx];
    const ok = await executar(() => repo.emitirCertificado(item.treinamentoId), "Certificado emitido! Mais um tesouro tirado do fundo do mar.");
    if (!ok) return;
    invalidar(keys.meusCertificados(userId), keys.meuResumo(userId));
    const atualizados = await queryClient.fetchQuery({ queryKey: keys.meusCertificados(userId), queryFn: () => repo.fetchMeusCertificados(userId) });
    setCertificadoAmostra(false);
    setCertificadoPreview(atualizados.find((t) => t.treinamentoId === item.treinamentoId) ?? null);
  }

  // Admin confere o modelo com os dados de um treinamento real e um aluno de exemplo.
  function visualizarModeloCertificado(treinamentoId) {
    const t = adminTrainings.find((x) => x.id === treinamentoId);
    if (!t) return;
    setCertificadoAmostra(true);
    setCertificadoPreview({
      treinamentoId, titulo: t.title, categoria: t.cat, cargaHoraria: t.dur, cargaHorariaMinutos: t.minutos,
      progresso: 100, aproveitamento: 95, emitido: true, codigo: "NXA-EXEMPLO", dataEmissao: new Date().toLocaleDateString("pt-BR"),
    });
  }

  // --- Favoritos ---
  async function alternarFavorito(treinamentoId) {
    const favorito = !favoritosIds.includes(treinamentoId);
    const ok = await executar(() => repo.definirFavorito(userId, treinamentoId, favorito));
    if (ok) invalidar(keys.favoritos(userId), keys.meuResumo(userId));
  }

  const FILTRO_FAVORITOS = "__favoritos__";
  const porCategoria = catFilter === "Todos" ? catalogo
    : catFilter === FILTRO_FAVORITOS ? favoritos
    : catalogo.filter((c) => c.cat === catFilter);
  const termoBusca = busca.trim().toLocaleLowerCase("pt-BR");
  const filtered = termoBusca
    ? porCategoria.filter((c) => `${c.title} ${c.cat} ${c.desc}`.toLocaleLowerCase("pt-BR").includes(termoBusca))
    : porCategoria;
  const navItems = mode === "admin" ? (isProfessor ? professorNavItems : adminNavItems) : userNavItems;

  function abrirCurso(courseId, lessonId = null) {
    const id = courseId ?? continuar?.curso?.id ?? catalogo[0]?.id;
    if (!id) return;
    setSelectedCourseId(id);
    setSelectedLessonId(lessonId);
    setMode("app");
    setActive("curso");
  }

  function abrirTrilha(trilha) {
    const etapa = trilha?.etapas?.find((e, i) => trilha.steps[i]?.status === "current" && e.treinamento_id) ?? trilha?.etapas?.find((e) => e.treinamento_id);
    if (etapa) abrirCurso(etapa.treinamento_id);
    else toast.info("Essa trilha ainda está em águas calmas: nenhum treinamento vinculado.");
  }

  function abrirPerfil() {
    setProfileMenuOpen(false);
    setSelectedLessonId(null);
    setMode("app");
    setActive("perfil");
  }

  async function sair() {
    setProfileMenuOpen(false);
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/" });
  }

  if (authLoading || !user || (perfilLoading && !perfil)) {
    return (
      <div className="nexa-root" style={{ alignItems: "center", justifyContent: "center" }}>
        <style>{css}</style>
        <span style={{ color: palette.textMuted, fontSize: 13 }}>Carregando...</span>
      </div>
    );
  }

  return (
    <div className="nexa-root">
      <style>{css}</style>
      <Toaster
        position="top-right"
        richColors={tema !== "oceano"}
        closeButton
        toastOptions={visualOceano ? { className: "nexa-toast" } : undefined}
        icons={visualOceano ? { success: <PeixeIcone className="nexa-toast-peixe" />, info: <PeixeIcone className="nexa-toast-peixe" /> } : undefined}
      />

      {/* Sidebar */}
      <aside className="nexa-sidebar">
        <div className="nexa-logo">
          <div className="nexa-logo-mark">
            <img src="/nexa-ai-logo.png?v=20260716" alt="Logo Nexa Academy" />
          </div>
          <div className="nexa-logo-wordmark">
            <div className="nexa-logo-text">Nexa</div>
            <div className="nexa-logo-academy">{visualOceano ? "Cardume" : "Academy"}</div>
            {mode === "admin" && <div className="nexa-logo-sub">Painel administrativo</div>}
          </div>
        </div>

        <div className="nexa-navscroll nexa-scroll">
          <div className="nexa-navgroup">
            {mode === "admin" && <div className="nexa-navlabel">Administração</div>}
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = mode === "admin" ? adminActive === item.key : active === item.key || (active === "curso" && item.key === "treinamentos");
              const children = mode === "admin" && "children" in item ? item.children : undefined;
              const expandido = !!children && (submenuAberto || children.some((c) => c.key === adminActive));
              return (
                <Fragment key={item.key}>
                  <div
                    className={`nexa-navitem ${isActive ? (mode === "admin" ? "adminactive" : "active") : ""}`}
                    onClick={() => {
                      if (mode === "admin") {
                        setAdminActive(item.key);
                        if (children) setSubmenuAberto(!expandido || !isActive);
                      } else {
                        setSelectedLessonId(null);
                        setActive(item.key);
                      }
                    }}
                  >
                    <Icon size={16} />
                    {visualOceano && item.key === "dashboard" ? "Início" : item.label}
                    {children && <ChevronDown size={14} className="nexa-navchevron" style={{ transform: expandido ? "rotate(180deg)" : undefined }} />}
                  </div>
                  {expandido && children.map((sub) => {
                    const SubIcon = sub.icon;
                    return (
                      <div
                        key={sub.key}
                        className={`nexa-navitem nexa-navsubitem ${adminActive === sub.key ? "adminactive" : ""}`}
                        onClick={() => setAdminActive(sub.key)}
                      >
                        <SubIcon size={15} />
                        {sub.label}
                      </div>
                    );
                  })}
                </Fragment>
              );
            })}
          </div>

        </div>

        {visualOceano && <div className="nexa-lado-frase">Aprender<br /><em>é crescer.</em><br />junto.</div>}
        <div className="nexa-sidebar-footer">
          {podePainel && <div
            className="nexa-mode-switch"
            style={
              mode === "app"
                ? { color: palette.amber, borderColor: "rgba(242,199,68,0.3)", background: "rgba(242,199,68,0.08)" }
                : { color: palette.cyan, borderColor: "rgba(45,212,232,0.3)", background: "rgba(45,212,232,0.08)" }
            }
            onClick={() => setMode(mode === "app" ? "admin" : "app")}
          >
            {mode === "app" ? <Shield size={14} /> : <ArrowLeft size={14} />}
            {mode === "app" ? (isProfessor ? "Painel do Professor" : "Painel Administrativo") : "Voltar ao App"}
          </div>}
        </div>
      </aside>

      {/* Main */}
      <main className="nexa-main">
        <div className="nexa-topbar">
          <div className="nexa-search">
            <Search size={15} />
            {mode === "admin" ? "Buscar usuários, treinamentos, logs..." : "Pesquisar cursos, documentações, autores..."}
          </div>
          <div className="nexa-topbar-icons">
            <button type="button" className="nexa-tema-toggle" onClick={alternarTema} title={tema === "oceano" ? "Ativar o tema claro" : "Ativar o tema escuro"} aria-pressed={tema === "oceano-claro"}>
              {tema === "oceano" ? <Sun size={16} /> : <Moon size={16} />}
              <span>{tema === "oceano" ? "Tema claro" : "Tema escuro"}</span>
            </button>
            <NotificationBell userId={userId} />
            <div className="nexa-profile-menu-wrap">
              <button
                type="button"
                className="nexa-avatar nexa-avatar-button"
                style={{ width: 46, height: 46 }}
                onClick={() => setProfileMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                aria-label="Abrir menu do usuário"
              >
                <AvatarConteudo nome={perfil?.nome || perfilEmail} foto={perfil?.avatar_url} />
              </button>
              {profileMenuOpen && (
                <>
                  <div className="nexa-profile-menu-backdrop" onClick={() => setProfileMenuOpen(false)} />
                  <div className="nexa-profile-menu" role="menu">
                    <button type="button" role="menuitem" onClick={abrirPerfil}><User size={16} /> Perfil</button>
                    <button type="button" role="menuitem" onClick={sair}><LogOut size={16} /> Logout</button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="nexa-content nexa-scroll">
          {/* ---------- USER: DETALHE DO CURSO ---------- */}
          {mode === "app" && active === "curso" && !selectedLessonId && (
            <CourseDetailView
              userId={userId}
              course={adminTrainings.find((c) => c.id === selectedCourseId)}
              matricula={progressoPorTreinamento.get(selectedCourseId)}
              isFavorite={favoritosIds.includes(selectedCourseId)}
              onToggleFavorite={() => alternarFavorito(selectedCourseId)}
              onBack={() => setActive("treinamentos")}
              onOpenLesson={(lessonId) => { setConclusaoDoCurso(null); setSelectedLessonId(lessonId); }}
              openConclusion={conclusaoDoCurso === selectedCourseId}
              onOpenCertificates={() => setActive("certificados")}
            />
          )}
          {mode === "app" && active === "curso" && selectedLessonId && (
            <LessonDetailView
              userId={userId}
              course={adminTrainings.find((c) => c.id === selectedCourseId)}
              matricula={progressoPorTreinamento.get(selectedCourseId)}
              lessonId={selectedLessonId}
              onBack={() => setSelectedLessonId(null)}
              onNavigate={(lessonId) => setSelectedLessonId(lessonId)}
              onFinish={() => { setConclusaoDoCurso(selectedCourseId); setSelectedLessonId(null); }}
            />
          )}

          {/* ---------- USER: INÍCIO (tema Oceano) ---------- */}
          {mode === "app" && active === "dashboard" && visualOceano && (
            <div className="nexa-dash-oceano">
              <div className="nexa-dash-top">
                <div className="nexa-dash-saudacao">
                  <span className="nexa-assinatura">nexa <em>&amp;</em> cardume.</span>
                  <h1 className="nexa-heading">Olá, {primeiroNome}.<br />Vamos continuar <em>sua jornada.</em></h1>
                  <p>A cada treinamento, um novo passo para o seu crescimento.</p>
                </div>
                <div className="nexa-card nexa-dash-continuar">
                  {continuar ? (
                    <>
                      <small>Continuar assistindo</small>
                      <h2>{continuar.curso.title}</h2>
                      <p>{continuar.curso.level} · {continuar.curso.dur}</p>
                      <div className="nexa-dash-progresso">
                        <div className="nexa-progress-track"><div className="nexa-progress-fill" style={{ width: `${continuar.matricula.progresso}%` }} /></div>
                        <span>{Math.round(continuar.matricula.progresso)}%</span>
                      </div>
                      <button className="nexa-btn-primary" onClick={() => abrirCurso(continuar.curso.id, continuar.matricula.ultima_aula_id)}>
                        <Play size={14} fill="#fff" /> Continuar aula
                      </button>
                    </>
                  ) : (
                    <>
                      <small>Comece agora</small>
                      <h2>{catalogo.length ? "Que tal começar um treinamento hoje?" : "Nenhum treinamento disponível ainda"}</h2>
                      <p>{catalogo.length ? `Explore os ${catalogo.length} treinamentos disponíveis.` : "Assim que novos treinamentos forem publicados, eles aparecem por aqui."}</p>
                      {catalogo.length > 0 && <button className="nexa-btn-primary" onClick={() => setActive("treinamentos")}><GraduationCap size={15} /> Ver treinamentos</button>}
                    </>
                  )}
                </div>
              </div>

              <div className="nexa-dash-stats">
                {[
                  { icon: GraduationCap, label: "Em andamento", valor: meuResumo?.em_andamento ?? 0 },
                  { icon: CheckCircle2, label: "Concluídos", valor: meuResumo?.concluidos ?? 0 },
                  { icon: Award, label: "Certificados", valor: meuResumo?.certificados ?? 0 },
                  { icon: Star, label: "Favoritos", valor: meuResumo?.favoritos ?? 0 },
                ].map(({ icon: Icone, label, valor }) => (
                  <div className="nexa-card nexa-dash-stat" key={label}>
                    <span className="nexa-dash-stat-icone"><Icone size={20} /></span>
                    <div><b>{String(valor).padStart(2, "0")}</b><span>{label}</span></div>
                  </div>
                ))}
              </div>

              {trilhaEmAndamento && (
                <div style={{ marginBottom: 26 }}>
                  <div className="nexa-dash-secao"><h2>Sua trilha — {trilhaEmAndamento.trilha.title}</h2><span className="nexa-see-all" onClick={() => { setSelectedTrilha(trilhaEmAndamento.indice); setActive("trilhas"); }}>Ver trilha completa <ArrowRight size={14} /></span></div>
                  <div className="nexa-card" style={{ padding: "18px 20px" }}><TrilhaTimeline steps={trilhaEmAndamento.trilha.steps} /></div>
                </div>
              )}

              <div className="nexa-dash-secao"><h2>Recomendados para você</h2><span className="nexa-see-all" onClick={() => setActive("treinamentos")}>Ver todos <ArrowRight size={14} /></span></div>
              <div className="nexa-grid-3">
                {[...catalogo].sort((a, b) => Number(a.progress === 100) - Number(b.progress === 100)).slice(0, 3).map((c) => (
                  <CourseCard key={c.id} c={c} onOpen={() => abrirCurso(c.id)} isFavorite={favoritosIds.includes(c.id)} onToggleFavorite={() => alternarFavorito(c.id)} />
                ))}
              </div>
            </div>
          )}

          {/* ---------- USER: TREINAMENTOS ---------- */}
          {mode === "app" && active === "treinamentos" && (
            <>
              {visualOceano ? (
                <div className="nexa-hero-oceano">
                  <small>Treinamentos</small>
                  <h1 className="nexa-heading">Conhecimento<br />que move o <em>cardume</em>.</h1>
                  <p>Acesse treinamentos pensados para o seu momento e acelere seu desenvolvimento.</p>
                  <label className="nexa-busca-grande">
                    <Search size={18} />
                    <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, tecnologia ou tema..." />
                  </label>
                </div>
              ) : (
                <div style={{ marginBottom: 18 }}>
                  <h1 className="nexa-heading" style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>Treinamentos</h1>
                  <p style={{ color: palette.textMuted, fontSize: 13, marginTop: 4 }}>{filtered.length} treinamentos disponíveis para o time de RPA</p>
                </div>
              )}
              <div className="nexa-pills-row" style={{ display: "flex", gap: 8, marginBottom: 22, overflowX: "auto", paddingBottom: 4 }}>
                {categories.map((cat) => (
                  <Fragment key={cat}>
                    <span className={`nexa-pill ${catFilter === cat ? "active" : ""}`} onClick={() => setCatFilter(cat)}>
                      {visualOceano && (() => { const I = iconeCategoria(cat); return <I size={20} />; })()}
                      {cat}
                    </span>
                    {cat === "Todos" && (
                      <span className={`nexa-pill nexa-pill-fav ${catFilter === FILTRO_FAVORITOS ? "active" : ""}`} onClick={() => setCatFilter(FILTRO_FAVORITOS)}>
                        {visualOceano ? <Heart size={20} fill={catFilter === FILTRO_FAVORITOS ? "currentColor" : "none"} /> : <Star size={12} fill={catFilter === FILTRO_FAVORITOS ? "currentColor" : "none"} />} Favoritos{favoritos.length > 0 ? ` (${favoritos.length})` : ""}
                      </span>
                    )}
                  </Fragment>
                ))}
              </div>
              {visualOceano && filtered.length > 0 && (
                <div className="nexa-destaque-titulo"><h2>{termoBusca ? "Resultados" : catFilter === "Todos" ? "Em destaque" : catFilter === FILTRO_FAVORITOS ? "Seus favoritos" : catFilter}</h2></div>
              )}
              {filtered.length > 0
                ? <div className="nexa-grid-3">{filtered.map((c) => <CourseCard key={c.id} c={c} onOpen={() => abrirCurso(c.id)} isFavorite={favoritosIds.includes(c.id)} onToggleFavorite={() => alternarFavorito(c.id)} />)}</div>
                : catFilter === FILTRO_FAVORITOS
                  ? (
                    <div className="nexa-card" style={{ padding: "48px 24px", textAlign: "center" }}>
                      <Star size={26} color={palette.textFaint} style={{ marginBottom: 12 }} />
                      <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Nenhum favorito ainda</div>
                      <div style={{ fontSize: 12.5, color: palette.textMuted, marginBottom: 16 }}>Clique na estrela de um treinamento para guardá-lo aqui.</div>
                      <button className="nexa-btn-ghost" type="button" onClick={() => setCatFilter("Todos")}>Ver todos os treinamentos</button>
                    </div>
                  )
                  : <EmptyCoursesState onShowAll={() => setCatFilter("Todos")} showAllAction={catFilter !== "Todos"} />}
            </>
          )}

          {/* ---------- USER: TRILHAS ---------- */}
          {mode === "app" && active === "trilhas" && (
            <>
              <div style={{ marginBottom: 18 }}>
                <h1 className="nexa-heading" style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>Trilhas de aprendizagem</h1>
                <p style={{ color: palette.textMuted, fontSize: 13, marginTop: 4 }}>Sequências completas de treinamentos organizadas por especialização</p>
              </div>

              <div className="nexa-grid-3" style={{ marginBottom: 28 }}>
                {trilhas.map((t, i) => (
                  <div
                    key={i}
                    className="nexa-card hoverable nexa-trilha-overview-card"
                    onClick={() => setSelectedTrilha(i)}
                    style={{ border: selectedTrilha === i ? `1px solid ${t.color}66` : undefined }}
                  >
                    {t.cover && <img className="nexa-trilha-cover" src={t.cover} alt="" />}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                      <Map size={18} color={t.color} />
                      {t.progress === 100 ? (
                        <span className="nexa-trilha-done-badge"><CheckCircle2 size={12} /> Concluída</span>
                      ) : (
                        <span className="nexa-badge" style={{ background: `${t.color}1A`, color: t.color }}>{t.modulos} módulos</span>
                      )}
                    </div>
                    <div style={{ fontFamily: "'Space Grotesk',sans-serif", fontWeight: 600, fontSize: 14.5, marginBottom: 6 }}>{t.title}</div>
                    <p style={{ fontSize: 12, color: palette.textMuted, lineHeight: 1.5, marginBottom: 14, minHeight: 36 }}>{t.desc}</p>
                    <div className="nexa-progress-track"><div className="nexa-progress-fill" style={{ width: `${t.progress}%`, background: t.progress === 100 ? "#2d7147" : "#111" }} /></div>
                    <div style={{ fontSize: 11, color: t.progress === 100 ? "#2d7147" : palette.textFaint, marginTop: 6, fontWeight: t.progress === 100 ? 600 : 400 }}>{t.progress === 100 ? "Trilha concluída" : `${t.progress}% concluído`}</div>
                    {t.progress < 100 && (
                      <button
                        type="button"
                        className="nexa-btn-primary nexa-trilha-card-button"
                        onClick={(e) => { e.stopPropagation(); setSelectedTrilha(i); abrirTrilha(t); }}
                      >
                        <Play size={14} fill="#fff" /> {t.progress > 0 ? "Continuar trilha" : "Começar trilha"}
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {trilhaAtual ? (
                <div className="nexa-card" style={{ padding: "22px 24px" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                    <div>
                      <div className="nexa-section-title">{trilhaAtual.title}</div>
                      <p style={{ fontSize: 12, color: palette.textMuted, marginTop: 4, maxWidth: 520 }}>{trilhaAtual.desc}</p>
                    </div>
                    {trilhaAtual.progress === 100
                      ? <span className="nexa-trilha-done-button"><CheckCircle2 size={15} /> Trilha concluída</span>
                      : <button className="nexa-btn-primary" onClick={() => abrirTrilha(trilhaAtual)}><Play size={14} fill="#fff" /> Continuar trilha</button>}
                  </div>
                  <div style={{ marginTop: 14 }}>
                    <TrilhaTimeline steps={trilhaAtual.steps} />
                  </div>
                </div>
              ) : (
                <div className="nexa-card" style={{ padding: 24, color: palette.textMuted, fontSize: 13 }}>Nenhuma trilha cadastrada ainda.</div>
              )}
            </>
          )}

          {/* ---------- USER: CERTIFICADOS ---------- */}
          {mode === "app" && active === "certificados" && (
            <>
              <div style={{ marginBottom: 22 }}>
                <h1 className="nexa-heading" style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>Certificados</h1>
                <p style={{ color: palette.textMuted, fontSize: 13, marginTop: 4 }}>
                  Emitidos automaticamente ao concluir o treinamento com no mínimo <strong style={{ color: palette.textPrimary }}>{APROVEITAMENTO_MINIMO}% de aproveitamento</strong> nas atividades.
                </p>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {meusTreinamentos.length === 0 && (
                  <div className="nexa-card" style={{ padding: 24, color: palette.textMuted, fontSize: 13 }}>
                    Você ainda não iniciou nenhum treinamento. Os certificados aparecem aqui conforme você avança.
                  </div>
                )}
                {meusTreinamentos.map((t, i) => {
                  const concluido = t.progresso >= 100;
                  const elegivel = isCertificateEligible({ ...t, progresso: concluido ? 100 : t.progresso });

                  return (
                    <div key={i} className="nexa-card" style={{ padding: 18, display: "flex", alignItems: "center", gap: 16 }}>
                      <div
                        className="nexa-stat-icon"
                        style={{
                          width: 42, height: 42, flexShrink: 0,
                          background: t.emitido ? `${palette.purple}1A` : elegivel ? `${palette.green}1A` : concluido ? "rgba(242,199,68,0.12)" : "rgba(148,163,205,0.1)",
                          color: t.emitido ? palette.purple : elegivel ? palette.green : concluido ? palette.amber : palette.textFaint,
                        }}
                      >
                        {t.emitido ? <Award size={19} /> : concluido ? <CheckCircle2 size={19} /> : <Clock size={19} />}
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600, fontFamily: "'Space Grotesk',sans-serif" }}>{t.titulo}</div>
                        <div style={{ fontSize: 11.5, color: palette.textFaint, marginTop: 2 }}>
                          {t.categoria} · {t.cargaHoraria}
                          {t.aproveitamento !== null && <> · Aproveitamento: <strong style={{ color: elegivel ? palette.green : palette.amber }}>{t.aproveitamento}%</strong></>}
                        </div>
                        {!concluido && (
                          <div style={{ marginTop: 8, maxWidth: 220 }}>
                            <div className="nexa-progress-track"><div className="nexa-progress-fill" style={{ width: `${t.progresso}%` }} /></div>
                          </div>
                        )}
                      </div>

                      <div style={{ flexShrink: 0, textAlign: "right" }}>
                        {t.emitido && (
                          <button className="nexa-btn-ghost" onClick={() => { setCertificadoAmostra(false); setCertificadoPreview(t); }}>
                            <Award size={14} /> Ver certificado
                          </button>
                        )}
                        {!t.emitido && elegivel && (
                          <button className="nexa-btn-primary" onClick={() => emitirCertificado(i)}>
                            <Sparkles size={14} /> Emitir certificado
                          </button>
                        )}
                        {!t.emitido && concluido && !elegivel && (
                          <span style={{ fontSize: 11.5, color: palette.amber, display: "flex", alignItems: "center", gap: 4, justifyContent: "flex-end" }}>
                            {t.aproveitamento === null ? "Aguardando nota do quiz" : "Aproveitamento insuficiente"}
                          </span>
                        )}
                        {!concluido && (
                          <span style={{ fontSize: 11.5, color: palette.textFaint }}>{Math.round(t.progresso)}% concluído</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="nexa-card" style={{ padding: 16, marginTop: 18, display: "flex", gap: 12, alignItems: "flex-start" }}>
                <Sparkles size={16} color={palette.purple} style={{ marginTop: 2, flexShrink: 0 }} />
                <p style={{ fontSize: 12, color: palette.textMuted, lineHeight: 1.6 }}>
                  A emissão é automática: assim que o treinamento atinge <strong style={{ color: palette.textPrimary }}>100% de progresso</strong> e a correção do quiz registra <strong style={{ color: palette.textPrimary }}>{APROVEITAMENTO_MINIMO}% ou mais</strong> de aproveitamento, o certificado interno da Hering fica disponível — sem necessidade de aprovação manual de um administrador.
                </p>
              </div>
            </>
          )}

          {mode === "app" && active === "configuracoes" && (
            <AdminPlaceholder title="Configurações" icon={Settings} />
          )}

          {/* ---------- USER: PERFIL ---------- */}
          {mode === "app" && active === "perfil" && (
            <>
              <div style={{ marginBottom: 22 }}>
                <h1 className="nexa-heading" style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>Meu perfil</h1>
                <p style={{ color: palette.textMuted, fontSize: 13, marginTop: 4 }}>Gerencie suas informações pessoais e segurança da conta</p>
              </div>

              <div className="nexa-grid-2col">
                {/* Coluna esquerda: dados + senha */}
                <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                  {/* Dados pessoais */}
                  <div className="nexa-card" style={{ padding: 22 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 20 }}>
                      <div className="nexa-avatar" style={{ width: 72, height: 72, fontSize: 22 }}>
                        <AvatarConteudo nome={perfil?.nome || perfilEmail} foto={perfil?.avatar_url} />
                      </div>
                      <div>
                        <div style={{ fontSize: 15, fontWeight: 600, fontFamily: "'Space Grotesk',sans-serif" }}>{perfil?.nome}</div>
                        <div style={{ fontSize: 12, color: palette.textFaint }}>{perfilEmail}</div>
                        <input ref={fotoInputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => trocarFoto(e.target.files?.[0])} />
                        <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                          <button className="nexa-btn-ghost" type="button" disabled={enviandoFoto} onClick={() => fotoInputRef.current?.click()}>
                            <Camera size={14} /> {enviandoFoto ? "Enviando..." : perfil?.avatar_url ? "Trocar foto" : "Enviar foto"}
                          </button>
                          {perfil?.avatar_url && <button className="nexa-btn-ghost" type="button" disabled={enviandoFoto} onClick={() => trocarFoto(null)}><Trash2 size={14} /> Remover</button>}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
                      <div>
                        <label style={{ fontSize: 11.5, color: palette.textMuted, display: "block", marginBottom: 6 }}>Nome completo<RequiredMark /></label>
                        <input
                          value={perfilNome}
                          onChange={(e) => { setPerfilNome(e.target.value); setPerfilSalvo(false); }}
                          style={{ width: "100%", background: palette.bgPanel, border: `1px solid ${palette.border}`, borderRadius: 9, padding: "9px 12px", color: palette.textPrimary, fontSize: 13, outline: "none" }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: 11.5, color: palette.textMuted, display: "block", marginBottom: 6 }}>Cargo</label>
                        <input
                          value={perfilCargo}
                          onChange={(e) => { setPerfilCargo(e.target.value); setPerfilSalvo(false); }}
                          style={{ width: "100%", background: palette.bgPanel, border: `1px solid ${palette.border}`, borderRadius: 9, padding: "9px 12px", color: palette.textPrimary, fontSize: 13, outline: "none" }}
                        />
                      </div>
                    </div>

                    <label style={{ fontSize: 11.5, color: palette.textMuted, display: "block", marginBottom: 6 }}>E-mail</label>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, background: palette.bgPanel, border: `1px solid ${palette.border}`, borderRadius: 9, padding: "9px 12px", marginBottom: 4 }}>
                      <span style={{ fontSize: 13, color: palette.textFaint, flex: 1 }}>{perfilEmail}</span>
                      <Lock size={13} color={palette.textFaint} />
                    </div>
                    <div style={{ fontSize: 11, color: palette.textFaint, marginBottom: 18 }}>
                      O e-mail é vinculado à sua conta e não pode ser alterado por aqui.
                    </div>

                    <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 12 }}>
                      {perfilSalvo && <span style={{ fontSize: 11.5, color: palette.green, display: "flex", alignItems: "center", gap: 4 }}><CheckCircle2 size={13} /> Alterações salvas</span>}
                      <button className="nexa-btn-primary" onClick={salvarPerfil}>Salvar alterações</button>
                    </div>
                  </div>

                  {/* Alterar senha */}
                  <div className="nexa-card" style={{ padding: 22 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                      <Lock size={15} color={palette.purple} />
                      <span className="nexa-section-title">Alterar senha</span>
                    </div>
                    <p style={{ fontSize: 12, color: palette.textMuted, marginBottom: 16 }}>Use uma senha com no mínimo 8 caracteres.</p>

                    <label style={{ fontSize: 11.5, color: palette.textMuted, display: "block", marginBottom: 6 }}>Senha atual<RequiredMark /></label>
                    <input
                      type="password"
                      value={senhaAtual}
                      onChange={(e) => setSenhaAtual(e.target.value)}
                      style={{ width: "100%", background: palette.bgPanel, border: `1px solid ${palette.border}`, borderRadius: 9, padding: "9px 12px", color: palette.textPrimary, fontSize: 13, outline: "none", marginBottom: 14 }}
                    />

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 6 }}>
                      <div>
                        <label style={{ fontSize: 11.5, color: palette.textMuted, display: "block", marginBottom: 6 }}>Nova senha<RequiredMark /></label>
                        <input
                          type="password"
                          value={novaSenha}
                          onChange={(e) => setNovaSenha(e.target.value)}
                          style={{ width: "100%", background: palette.bgPanel, border: `1px solid ${tentouSalvarSenha && !novaSenhaValida ? "#F2596B" : palette.border}`, borderRadius: 9, padding: "9px 12px", color: palette.textPrimary, fontSize: 13, outline: "none" }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: 11.5, color: palette.textMuted, display: "block", marginBottom: 6 }}>Confirmar nova senha<RequiredMark /></label>
                        <input
                          type="password"
                          value={confirmarSenha}
                          onChange={(e) => setConfirmarSenha(e.target.value)}
                          style={{ width: "100%", background: palette.bgPanel, border: `1px solid ${tentouSalvarSenha && !senhasConferem ? "#F2596B" : palette.border}`, borderRadius: 9, padding: "9px 12px", color: palette.textPrimary, fontSize: 13, outline: "none" }}
                        />
                      </div>
                    </div>

                    <div style={{ minHeight: 18, marginBottom: 10 }}>
                      {tentouSalvarSenha && !novaSenhaValida && <div style={{ fontSize: 11.5, color: "#F2596B" }}>A nova senha precisa ter no mínimo 8 caracteres.</div>}
                      {tentouSalvarSenha && novaSenhaValida && !senhasConferem && <div style={{ fontSize: 11.5, color: "#F2596B" }}>As senhas não coincidem.</div>}
                      {senhaSalva && <div style={{ fontSize: 11.5, color: palette.green, display: "flex", alignItems: "center", gap: 4 }}><CheckCircle2 size={13} /> Senha atualizada com sucesso</div>}
                    </div>

                    <div style={{ display: "flex", justifyContent: "flex-end" }}>
                      <button className="nexa-btn-primary" onClick={salvarSenha}>Atualizar senha</button>
                    </div>
                  </div>
                </div>

                {/* Coluna direita: resumo + favoritos */}
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div className="nexa-grid-4" style={{ gridTemplateColumns: "1fr 1fr" }}>
                    <StatCard icon={GraduationCap} label="Em andamento" value={meuResumo?.em_andamento ?? 0} color={palette.cyan} />
                    <StatCard icon={Award} label="Certificados" value={meuResumo?.certificados ?? 0} color={palette.purple} />
                  </div>

                  <div className="nexa-card" style={{ padding: 18 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                      <Star size={15} color={palette.amber} />
                      <span className="nexa-section-title">Treinamentos favoritos</span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      {favoritos.length === 0 && (
                        <div style={{ fontSize: 12, color: palette.textMuted }}>Marque treinamentos com a estrela na página do curso para vê-los aqui.</div>
                      )}
                      {favoritos.map((c) => {
                        const Icon = c.icon;
                        return (
                          <div key={c.id} className="nexa-side-item" style={{ cursor: "pointer" }} onClick={() => abrirCurso(c.id)}>
                            <div className="nexa-favorite-cover" style={{ background: `linear-gradient(135deg, ${c.grad[0]}, ${c.grad[1]})` }}>
                              {c.cover
                                ? <img src={c.cover} alt={`Capa do curso ${c.title}`} />
                                : <Icon size={15} color="#fff" />}
                            </div>
                            <div style={{ flex: 1 }}>
                              <div style={{ fontSize: 12.5 }}>{c.title}</div>
                              <div style={{ fontSize: 11, color: palette.textFaint }}>{c.cat}</div>
                            </div>
                            <Star size={14} color={palette.amber} fill={palette.amber} />
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="nexa-card" style={{ padding: 18 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                      <ShieldCheck size={15} color={palette.cyan} />
                      <span className="nexa-section-title">Conta da plataforma</span>
                    </div>
                    <p style={{ fontSize: 12, color: palette.textMuted, lineHeight: 1.5 }}>
                      Seu perfil de aprendizagem e o acesso aos treinamentos são gerenciados pelo time administrativo da Nexa Academy.
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ---------- ADMIN: DASHBOARD ---------- */}
          {mode === "admin" && adminActive === "admin-dashboard" && (
            <>
              <div style={{ marginBottom: 22 }}>
                <h1 className="nexa-heading" style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>Painel Administrativo</h1>
                <p style={{ color: palette.textMuted, fontSize: 13, marginTop: 4 }}>Visão geral da plataforma Nexa Academy</p>
              </div>

              <div className="nexa-grid-4" style={{ marginBottom: 18 }}>
                <StatCard icon={Users} label="Usuários" value={adminResumo?.usuarios ?? 0} color={palette.cyan} />
                <StatCard icon={GraduationCap} label="Treinamentos ativos" value={adminResumo?.treinamentos_ativos ?? 0} color={palette.blue} />
                <StatCard icon={CheckCircle2} label="Concluídos" value={adminResumo?.concluidos ?? 0} color={palette.green} />
                <StatCard icon={Award} label="Certificados emitidos" value={adminResumo?.certificados ?? 0} color={palette.purple} />
              </div>

              <div className="nexa-grid-2col">
                <div className="nexa-card" style={{ padding: 20 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                    <span className="nexa-section-title">Horas de treinamento por mês</span>
                    {variacaoMensal !== null && (
                      <span style={{ fontSize: 11.5, color: variacaoMensal >= 0 ? palette.green : "#F2596B", display: "flex", alignItems: "center", gap: 4 }}>
                        <TrendingUp size={13} /> {variacaoMensal >= 0 ? "+" : ""}{variacaoMensal}% vs. mês anterior
                      </span>
                    )}
                  </div>
                  <div className="nexa-bar-wrap">
                    {monthlyHours.map((m, i) => (
                      <div key={i} title={`${m.horas}h`} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center" }}>
                        <div style={{ width: "100%", display: "flex", alignItems: "flex-end", height: 90 }}>
                          <div className="nexa-bar" style={{ height: `${m.v}%`, opacity: i === monthlyHours.length - 1 ? 1 : 0.65 }} />
                        </div>
                        <span className="nexa-bar-label">{m.mes}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="nexa-card" style={{ padding: 20 }}>
                  <div className="nexa-section-title" style={{ marginBottom: 14 }}>Cursos mais acessados</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {topCourses.length === 0 && <div style={{ fontSize: 12, color: palette.textMuted }}>Nenhum acesso registrado ainda.</div>}
                    {topCourses.map((c, i) => (
                      <div key={i}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5 }}>
                          <span>{c.name}</span>
                          <span style={{ color: palette.textFaint }}>{c.acessos}</span>
                        </div>
                        <div className="nexa-progress-track"><div className="nexa-progress-fill" style={{ width: `${(c.acessos / maxAcessos) * 100}%` }} /></div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

            </>
          )}

          {/* ---------- ADMIN: USUÁRIOS ---------- */}
          {mode === "admin" && adminActive === "admin-usuarios" && (
            <>
              <div style={{ marginBottom: 18, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <h1 className="nexa-heading" style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>Usuários</h1>
                  <p style={{ color: palette.textMuted, fontSize: 13, marginTop: 4 }}>{adminUsers.length} colaboradores cadastrados na plataforma</p>
                </div>
                <button className="nexa-btn-primary" onClick={() => setShowCadastroModal(true)}><PlusCircle size={15} /> Cadastrar usuário</button>
              </div>
              <div className="nexa-card" style={{ padding: 18 }}>
                <table className="nexa-table">
                  <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Perfil de conteúdo</th><th>Status</th><th>Último acesso</th><th></th></tr></thead>
                  <tbody>
                    {adminUsers.map((u) => (
                      <tr key={u.id}>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <div className="nexa-avatar" style={{ width: 26, height: 26, fontSize: 10 }}><AvatarConteudo nome={u.name} foto={u.foto} /></div>
                            {u.name}
                          </div>
                        </td>
                        <td style={{ color: palette.textMuted }}>{u.email}</td>
                        <td>{u.perfil}</td>
                        <td>
                          {u.perfilDb === "administrador" ? (
                            <span style={{ color: palette.textFaint, fontSize: 12 }}>Vê tudo (admin)</span>
                          ) : (
                            <select
                              className="nexa-input"
                              aria-label={`Perfil de conteúdo de ${u.name}`}
                              style={{ minWidth: 150, padding: "5px 8px", fontSize: 12 }}
                              value={u.perfilConteudoId}
                              onChange={(e) => alterarUsuario(u, { perfil_conteudo_id: e.target.value || null }, true)}
                            >
                              <option value="">Sem perfil (vê tudo)</option>
                              {perfisConteudo.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                            </select>
                          )}
                        </td>
                        <td><span className="nexa-status-dot" style={{ background: u.status === "ativo" ? palette.green : palette.textFaint }} />{u.status === "ativo" ? "Ativo" : "Inativo"}</td>
                        <td style={{ color: palette.textFaint }}>{u.acesso}</td>
                        <td style={{ position: "relative", textAlign: "right" }}>
                          {u.id !== userId && (
                            <button
                              type="button"
                              onClick={() => setMenuUsuarioId(menuUsuarioId === u.id ? null : u.id)}
                              style={{ background: "transparent", border: "none", padding: 4, cursor: "pointer", borderRadius: 6 }}
                              aria-label="Ações do usuário"
                            >
                              <MoreHorizontal size={15} color={palette.textFaint} />
                            </button>
                          )}
                          {menuUsuarioId === u.id && (
                            <>
                              <div onClick={() => setMenuUsuarioId(null)} style={{ position: "fixed", inset: 0, zIndex: 40 }} />
                              <div style={{ position: "absolute", top: "100%", right: 8, marginTop: 4, background: palette.bgPanel, border: `1px solid ${palette.borderStrong}`, borderRadius: 10, boxShadow: "0 10px 30px rgba(0,0,0,0.15)", minWidth: 190, zIndex: 41, overflow: "hidden" }}>
                                {[
                                  { valor: "usuario", rotulo: "Tornar aluno", Icone: User },
                                  { valor: "professor", rotulo: "Tornar professor", Icone: GraduationCap },
                                  { valor: "administrador", rotulo: "Tornar administrador", Icone: Shield },
                                ].filter((op) => op.valor !== u.perfilDb).map(({ valor, rotulo, Icone }, idx) => (
                                  <button
                                    key={valor}
                                    type="button"
                                    onClick={() => alterarUsuario(u, { perfil: valor })}
                                    style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", background: "transparent", border: "none", color: palette.textPrimary, padding: "9px 12px", fontSize: 12.5, cursor: "pointer", textAlign: "left", borderTop: idx ? `1px solid ${palette.border}` : "none" }}
                                  >
                                    <Icone size={13} color={palette.cyan} /> {rotulo}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => alterarUsuario(u, { status: u.status === "ativo" ? "inativo" : "ativo" })}
                                  style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", background: "transparent", border: "none", color: u.status === "ativo" ? "#F2596B" : palette.textPrimary, padding: "9px 12px", fontSize: 12.5, cursor: "pointer", textAlign: "left", borderTop: `1px solid ${palette.border}` }}
                                >
                                  {u.status === "ativo" ? <><X size={13} /> Desativar acesso</> : <><CheckCircle2 size={13} /> Reativar acesso</>}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => { setMenuUsuarioId(null); setSenhaUsuario(u); }}
                                  style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", background: "transparent", border: "none", color: palette.textPrimary, padding: "9px 12px", fontSize: 12.5, cursor: "pointer", textAlign: "left", borderTop: `1px solid ${palette.border}` }}
                                >
                                  <KeyRound size={13} color={palette.cyan} /> Definir senha
                                </button>
                              </div>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* ---------- ADMIN: TREINAMENTOS ---------- */}
          {mode === "admin" && adminActive === "admin-treinamentos" && (
            <>
              <div style={{ marginBottom: 18, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <h1 className="nexa-heading" style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>{isProfessor ? "Meus treinamentos" : "Treinamentos"}</h1>
                  <p style={{ color: palette.textMuted, fontSize: 13, marginTop: 4 }}>
                    {isProfessor
                      ? "Ao salvar, o treinamento vai para a aprovação de um administrador e só aparece para os alunos depois de aprovado."
                      : `${painelTrainings.length} treinamentos cadastrados na plataforma`}
                    {!isProfessor && aguardandoAprovacao > 0 && <strong style={{ color: palette.amber, marginLeft: 8 }}>· {aguardandoAprovacao} aguardando aprovação</strong>}
                  </p>
                </div>
                <button className="nexa-btn-primary" onClick={abrirNovoTreino}><PlusCircle size={15} /> Novo treinamento</button>
              </div>
              <div className="nexa-card" style={{ padding: 18 }}>
                <table className="nexa-table">
                  <thead><tr><th>Título</th><th>Categoria</th><th>Nível</th><th>Duração</th><th>Alunos</th><th>Status</th><th>Aprovação</th><th></th></tr></thead>
                  <tbody>
                    {painelTrainings.length === 0 && (
                      <tr><td colSpan={8} style={{ color: palette.textMuted, textAlign: "center", padding: 24 }}>{isProfessor ? "Você ainda não criou nenhum treinamento." : "Nenhum treinamento cadastrado."}</td></tr>
                    )}
                    {painelTrainings.map((t, i) => {
                      const Icon = t.icon;
                      return (
                        <tr key={i}>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                              <div style={{ width: 30, height: 30, borderRadius: 8, background: `linear-gradient(135deg, ${t.grad[0]}, ${t.grad[1]})`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                                <Icon size={14} color="#fff" />
                              </div>
                              <span style={{ fontWeight: 500 }}>{t.title}</span>
                            </div>
                          </td>
                          <td style={{ color: palette.textMuted }}>{t.cat}</td>
                          <td>{t.level}</td>
                          <td style={{ color: palette.textMuted }}>{t.dur}</td>
                          <td>{t.alunos}</td>
                          <td><span className="nexa-status-dot" style={{ background: t.status === "ativo" ? palette.green : palette.textFaint }} />{t.status === "ativo" ? "Ativo" : "Inativo"}{t.naoListado && <span style={{ marginLeft: 8, fontSize: 10.5, color: palette.textFaint }}>· Não listado</span>}</td>
                          <td>
                            <span className="nexa-status-dot" style={{ background: t.aprovacao === "aprovado" ? palette.green : t.aprovacao === "recusado" ? "#F2596B" : palette.amber }} />
                            {t.aprovacao === "aprovado" ? "Aprovado" : t.aprovacao === "recusado" ? "Recusado" : "Em análise"}
                            {t.aprovacao === "recusado" && t.aprovacaoMotivo && <div style={{ fontSize: 10.5, color: palette.textFaint, marginTop: 2, maxWidth: 220 }}>Motivo: {t.aprovacaoMotivo}</div>}
                          </td>
                          <td style={{ position: "relative", textAlign: "right" }}>
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); setMenuTreinoIdx(menuTreinoIdx === i ? null : i); }}
                              style={{ background: "transparent", border: "none", padding: 4, cursor: "pointer", borderRadius: 6 }}
                              aria-label="Ações"
                            >
                              <MoreHorizontal size={15} color={palette.textFaint} />
                            </button>
                            {menuTreinoIdx === i && (
                              <>
                                <div
                                  onClick={() => setMenuTreinoIdx(null)}
                                  style={{ position: "fixed", inset: 0, zIndex: 40 }}
                                />
                                <div
                                  style={{
                                    position: "absolute", top: "100%", right: 8, marginTop: 4,
                                    background: palette.bgPanel, border: `1px solid ${palette.borderStrong}`,
                                    borderRadius: 10, boxShadow: "0 10px 30px rgba(0,0,0,0.45)",
                                    minWidth: 150, zIndex: 41, overflow: "hidden",
                                  }}
                                >
                                  {isAdmin && t.aprovacao !== "aprovado" && (
                                    <button
                                      type="button"
                                      onClick={() => definirAprovacao(i, "aprovado")}
                                      style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", background: "transparent", border: "none", color: palette.textPrimary, padding: "9px 12px", fontSize: 12.5, cursor: "pointer", textAlign: "left", borderBottom: `1px solid ${palette.border}` }}
                                    >
                                      <CheckCircle2 size={13} color={palette.green} /> Aprovar
                                    </button>
                                  )}
                                  {isAdmin && t.aprovacao === "em_analise" && (
                                    <button
                                      type="button"
                                      onClick={() => definirAprovacao(i, "recusado")}
                                      style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", background: "transparent", border: "none", color: palette.textPrimary, padding: "9px 12px", fontSize: 12.5, cursor: "pointer", textAlign: "left", borderBottom: `1px solid ${palette.border}` }}
                                    >
                                      <X size={13} color="#F2596B" /> Recusar
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => editarTreinamento(i)}
                                    style={{
                                      display: "flex", alignItems: "center", gap: 8, width: "100%",
                                      background: "transparent", border: "none", color: palette.textPrimary,
                                      padding: "9px 12px", fontSize: 12.5, cursor: "pointer", textAlign: "left",
                                    }}
                                  >
                                    <Settings size={13} color={palette.cyan} /> Editar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => excluirTreinamento(i)}
                                    style={{
                                      display: "flex", alignItems: "center", gap: 8, width: "100%",
                                      background: "transparent", border: "none", color: "#F2596B",
                                      padding: "9px 12px", fontSize: 12.5, cursor: "pointer", textAlign: "left",
                                      borderTop: `1px solid ${palette.border}`,
                                    }}
                                  >
                                    <X size={13} /> Excluir
                                  </button>
                                </div>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* ---------- ADMIN: CERTIFICADOS ---------- */}
          {mode === "admin" && adminActive === "admin-certificados" && (
            <AdminCertificatesView
              trainings={[...adminTrainings].sort((a, b) => a.title.localeCompare(b.title, "pt-BR"))}
              onPreview={visualizarModeloCertificado}
            />
          )}

          {/* ---------- ADMIN: TRILHAS ---------- */}
          {mode === "admin" && adminActive === "admin-trilhas" && <AdminTrilhasView trainings={adminTrainings} />}
          {mode === "admin" && adminActive === "admin-perfis" && <AdminPerfisView trainings={adminTrainings} usuariosPorPerfil={usuariosPorPerfil} />}

          {/* ---------- ADMIN: QUIZZES ---------- */}
          {mode === "admin" && adminActive === "admin-quizzes" && <AdminQuizzesView key="quiz" modo="quiz" trainings={isProfessor ? painelTrainings.filter((t) => t.aprovacao !== "aprovado") : painelTrainings} somenteDosTreinamentos={isProfessor} />}

          {/* ---------- ADMIN: PROVAS FINAIS ---------- */}
          {mode === "admin" && adminActive === "admin-provas" && <AdminQuizzesView key="prova" modo="prova" trainings={isProfessor ? painelTrainings.filter((t) => t.aprovacao !== "aprovado") : painelTrainings} somenteDosTreinamentos={isProfessor} />}

          {/* ---------- ADMIN: outras seções (placeholder) ---------- */}
          {mode === "admin" && !["admin-dashboard", "admin-usuarios", "admin-perfis", "admin-treinamentos", "admin-certificados", "admin-trilhas", "admin-quizzes", "admin-provas"].includes(adminActive) && (
            <AdminPlaceholder
              title={adminNavFlat.find((n) => n.key === adminActive)?.label || ""}
              icon={adminNavFlat.find((n) => n.key === adminActive)?.icon || Folder}
            />
          )}
        </div>
      </main>

      {/* Admin: definir senha de um usuário */}
      {senhaUsuario && <AdminSetPasswordModal usuario={senhaUsuario} onClose={() => setSenhaUsuario(null)} />}

      {/* Senha temporária definida pelo admin: bloqueia o app até a pessoa criar a própria. */}
      {perfil?.trocar_senha && userId && (
        <ForcePasswordChange userId={userId} onConcluido={() => invalidar(keys.perfil(userId))} onSair={sair} />
      )}

      {/* Modal: Certificado emitido */}
      {certificadoPreview && (
        <CertificatePreviewModal
          recipientName={certificadoAmostra ? "Nome do Aluno" : perfil?.nome ?? ""}
          training={certificadoPreview}
          onClose={() => setCertificadoPreview(null)}
        />
      )}

      {/* Modal: Cadastrar usuário */}
      {showCadastroModal && (
        <div
          style={{
            position: "absolute", inset: 0, background: "rgba(3,6,14,0.65)",
            backdropFilter: "blur(3px)", zIndex: 60,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}
          {...fecharAoClicarFora(resetCadastro)}
        >
          <div
            className="nexa-card"
            style={{ width: 380, padding: 22, border: "1px solid rgba(155,107,255,0.25)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
              <span className="nexa-section-title">Cadastrar usuário</span>
              <X size={16} style={{ cursor: "pointer", color: palette.textMuted }} onClick={resetCadastro} />
            </div>
            <p style={{ fontSize: 12, color: palette.textMuted, marginBottom: 18 }}>
              Apenas e-mails corporativos <strong style={{ color: palette.textPrimary }}>{DOMINIO_PERMITIDO}</strong> podem ser cadastrados. O colaborador receberá um link por e-mail para acessar e definir a senha.
            </p>

            <label style={{ fontSize: 11.5, color: palette.textMuted, display: "block", marginBottom: 6 }}>Nome completo<RequiredMark /></label>
            <input
              value={novoNome}
              onChange={(e) => setNovoNome(e.target.value)}
              placeholder="Ex: Maria da Silva"
              style={{
                width: "100%", background: palette.bgPanel, border: `1px solid ${palette.border}`,
                borderRadius: 9, padding: "9px 12px", color: palette.textPrimary, fontSize: 13,
                outline: "none", marginBottom: 14,
              }}
            />

            <label style={{ fontSize: 11.5, color: palette.textMuted, display: "block", marginBottom: 6 }}>E-mail corporativo<RequiredMark /></label>
            <input
              value={novoEmail}
              onChange={(e) => setNovoEmail(e.target.value)}
              placeholder="nome@ciahering.com.br"
              style={{
                width: "100%", background: palette.bgPanel,
                border: `1px solid ${tentouEnviar && !emailValido ? "#F2596B" : palette.border}`,
                borderRadius: 9, padding: "9px 12px", color: palette.textPrimary, fontSize: 13,
                outline: "none", marginBottom: 6,
              }}
            />
            <div style={{ minHeight: 18, marginBottom: 14 }}>
              {tentouEnviar && !emailValido && (
                <span style={{ fontSize: 11.5, color: "#F2596B" }}>
                  Use um e-mail corporativo válido, terminado em {DOMINIO_PERMITIDO}
                </span>
              )}
              {!tentouEnviar && novoEmail.length > 0 && emailValido && (
                <span style={{ fontSize: 11.5, color: palette.green, display: "flex", alignItems: "center", gap: 4 }}>
                  <CheckCircle2 size={12} /> Domínio corporativo válido
                </span>
              )}
            </div>

            <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
              <button className="nexa-btn-ghost" style={{ flex: 1, justifyContent: "center" }} onClick={resetCadastro}>Cancelar</button>
              <button
                className="nexa-btn-primary"
                style={{ flex: 1, justifyContent: "center", opacity: podeEnviar ? 1 : 0.5, cursor: podeEnviar ? "pointer" : "not-allowed" }}
                onClick={cadastrarUsuario}
                disabled={enviandoCadastro}
              >
                {enviandoCadastro ? "Enviando..." : "Enviar convite"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Novo treinamento */}
      {showTreinamentoModal && (
        <div
          style={{
            position: "absolute", inset: 0, background: "rgba(3,6,14,0.65)",
            backdropFilter: "blur(3px)", zIndex: 60,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}
          {...fecharAoClicarFora(resetTreinoModal)}
        >
          <div
            className="nexa-card nexa-scroll"
            style={{ width: 560, maxHeight: "88vh", overflowY: "auto", padding: 22, border: "1px solid rgba(45,212,232,0.25)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
              <span className="nexa-section-title">{editandoTreinoIdx !== null ? "Editar treinamento" : "Novo treinamento"}</span>
              <X size={16} style={{ cursor: "pointer", color: palette.textMuted }} onClick={resetTreinoModal} />
            </div>
            <p style={{ fontSize: 12, color: palette.textMuted, marginBottom: 18 }}>
              Cadastre um novo treinamento na Nexa Academy. Ele ficará imediatamente disponível para o time.
            </p>

            <label style={{ fontSize: 11.5, color: palette.textMuted, display: "block", marginBottom: 6 }}>Título<RequiredMark /></label>
            <input
              value={novoTreino.title}
              onChange={(e) => setNovoTreino({ ...novoTreino, title: e.target.value })}
              placeholder="Ex: Blue Prism Avançado"
              style={{
                width: "100%", background: palette.bgPanel,
                border: `1px solid ${tentouSalvarTreino && !tituloTreinoValido ? "#F2596B" : palette.border}`,
                borderRadius: 9, padding: "9px 12px", color: palette.textPrimary, fontSize: 13,
                outline: "none", marginBottom: 14,
              }}
            />

            <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: 11.5, color: palette.textMuted, display: "block", marginBottom: 6 }}>Categoria</label>
                <select
                  value={novoTreino.cat}
                  onChange={(e) => setNovoTreino({ ...novoTreino, cat: e.target.value })}
                  style={{
                    width: "100%", background: palette.bgPanel, border: `1px solid ${palette.border}`,
                    borderRadius: 9, padding: "9px 12px", color: palette.textPrimary, fontSize: 13, outline: "none",
                  }}
                >
                  <option value="">Sem categoria</option>
                  {categoriasDb.map((c) => <option key={c.id} value={c.nome}>{c.nome}</option>)}
                  <option value={NOVA_CATEGORIA}>+ Criar nova categoria</option>
                </select>
                {criandoCategoria && (
                  <input
                    autoFocus
                    value={novaCategoria}
                    onChange={(e) => setNovaCategoria(e.target.value)}
                    placeholder="Nome da nova categoria *"
                    style={{
                      width: "100%", marginTop: 8, background: palette.bgPanel,
                      border: `1px solid ${tentouSalvarTreino && !categoriaValida ? "#F2596B" : palette.border}`,
                      borderRadius: 9, padding: "9px 12px", color: palette.textPrimary, fontSize: 13, outline: "none",
                    }}
                  />
                )}
                {criandoCategoria && tentouSalvarTreino && !categoriaValida && (
                  <div style={{ marginTop: 4, color: "#F2596B", fontSize: 11 }}>Informe o nome da categoria.</div>
                )}
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: 11.5, color: palette.textMuted, display: "block", marginBottom: 6 }}>Nível</label>
                <select
                  value={novoTreino.level}
                  onChange={(e) => setNovoTreino({ ...novoTreino, level: e.target.value })}
                  style={{
                    width: "100%", background: palette.bgPanel, border: `1px solid ${palette.border}`,
                    borderRadius: 9, padding: "9px 12px", color: palette.textPrimary, fontSize: 13, outline: "none",
                  }}
                >
                  {["Básico", "Intermediário", "Avançado"].map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              </div>
              <div style={{ width: 140 }}>
                <label style={{ fontSize: 11.5, color: palette.textMuted, display: "block", marginBottom: 6 }}>Duração (horas)<RequiredMark /></label>
                <input
                  value={duracaoEfetiva}
                  onChange={(e) => setNovoTreino((prev) => ({ ...prev, durManual: true, dur: mascaraHoras(e.target.value, prev.durManual ? prev.dur : duracaoEfetiva) }))}
                  inputMode="numeric"
                  maxLength={5}
                  placeholder="02:30"
                  title="Carga horária no formato HH:MM"
                  style={{
                    width: "100%", background: palette.bgPanel,
                    border: `1px solid ${tentouSalvarTreino && !duracaoTreinoValida ? "#F2596B" : palette.border}`,
                    borderRadius: 9, padding: "9px 12px", color: palette.textPrimary, fontSize: 13, outline: "none",
                  }}
                />
                <div style={{ marginTop: 3, fontSize: 10, color: palette.textFaint, lineHeight: 1.3 }}>
                  {Object.values(medicaoVideo).includes("medindo")
                    ? "Medindo os vídeos..."
                    : duracaoSomaVideos
                      ? (novoTreino.durManual
                        ? (duracaoSomaVideos !== novoTreino.dur
                          ? <>Vídeos somam {duracaoSomaVideos} · <button type="button" onClick={() => setNovoTreino((prev) => ({ ...prev, durManual: false, dur: "" }))} style={{ background: "none", border: "none", padding: 0, color: palette.blue, fontSize: 10, cursor: "pointer", textDecoration: "underline" }}>usar</button></>
                          : "Igual à soma dos vídeos")
                        : "Sugestão: soma dos vídeos (editável)")
                      : itensVideo.length && !novoTreino.durManual ? "Vídeo não medido: preencha" : ""}
                </div>
              </div>
            </div>

            <label style={{ fontSize: 11.5, color: palette.textMuted, display: "block", marginBottom: 6 }}>Descrição (opcional)</label>
            <textarea
              value={novoTreino.desc}
              onChange={(e) => setNovoTreino({ ...novoTreino, desc: e.target.value })}
              placeholder="Do que se trata este treinamento?"
              rows={3}
              style={{
                width: "100%", background: palette.bgPanel, border: `1px solid ${palette.border}`,
                borderRadius: 9, padding: "9px 12px", color: palette.textPrimary, fontSize: 13,
                outline: "none", marginBottom: 6, resize: "vertical", fontFamily: "inherit",
              }}
            />

            <label style={{ display: "flex", alignItems: "flex-start", gap: 8, margin: "6px 0 4px", fontSize: 12.5, color: palette.textPrimary, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={!!novoTreino.naoListado}
                onChange={(e) => setNovoTreino({ ...novoTreino, naoListado: e.target.checked })}
                style={{ marginTop: 2 }}
              />
              <span>
                Treinamento não listado
                <span style={{ display: "block", fontSize: 11, color: palette.textMuted }}>Não aparece no catálogo dos alunos; segue acessível por matrícula ou trilha.</span>
              </span>
            </label>

            <label style={{ fontSize: 11.5, color: palette.textMuted, display: "block", margin: "10px 0 6px" }}>Capa (opcional)</label>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div
                style={{
                  width: 128, aspectRatio: "16/9", borderRadius: 9, flexShrink: 0, overflow: "hidden",
                  border: `1px dashed ${palette.border}`, background: "rgba(148,163,205,0.08)",
                  display: "flex", alignItems: "center", justifyContent: "center", color: palette.textFaint,
                }}
              >
                {novoTreino.capa ? <img src={novoTreino.capa} alt="Capa do treinamento" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <ImagePlus size={18} />}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <label
                    style={{
                      display: "inline-flex", alignItems: "center", gap: 5,
                      background: "transparent", border: `1px solid ${palette.border}`,
                      color: palette.textPrimary, padding: "5px 10px", borderRadius: 7,
                      fontSize: 11.5, cursor: "pointer",
                    }}
                  >
                    <PlusCircle size={12} color={palette.cyan} />
                    {novoTreino.capa ? "Trocar capa" : "Enviar capa"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      style={{ display: "none" }}
                      onChange={(e) => {
                        const file = e.target.files && e.target.files[0];
                        e.target.value = "";
                        if (!file) return;
                        if (!file.type.startsWith("image/")) return toast.error("A capa precisa ser uma imagem (PNG, JPG ou WEBP).");
                        if (file.size > 5 * 1024 * 1024) return toast.error("A capa pode ter no máximo 5 MB.");
                        const reader = new FileReader();
                        reader.onload = () => setNovoTreino((prev) => ({ ...prev, capa: String(reader.result || "") }));
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                  {novoTreino.capa && (
                    <button
                      type="button"
                      onClick={() => setNovoTreino((prev) => ({ ...prev, capa: "" }))}
                      style={{ background: "transparent", border: "none", color: palette.textFaint, fontSize: 11.5, cursor: "pointer", padding: "5px 6px" }}
                    >
                      Remover
                    </button>
                  )}
                </div>
                <span style={{ fontSize: 10.5, color: palette.textFaint }}>PNG, JPG ou WEBP · até 5 MB · formato 16:9. Sem capa, o card usa o degradê.</span>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", margin: "18px 0 10px" }}>
              <span className="nexa-section-title">Conteúdo do treinamento</span>
              <button
                type="button"
                onClick={addModulo}
                style={{
                  display: "flex", alignItems: "center", gap: 5, background: "transparent",
                  border: `1px solid ${palette.borderStrong}`, color: palette.cyan,
                  padding: "5px 10px", borderRadius: 8, fontSize: 12, cursor: "pointer",
                }}
              >
                <PlusCircle size={13} /> Adicionar módulo
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 10 }}>
              {novoTreino.modulos.map((m, mIdx) => {
                const moduloInvalido = tentouSalvarTreino && m.titulo.trim().length === 0;
                return (
                  <div
                    key={mIdx}
                    style={{
                      background: palette.bgPanel, border: `1px solid ${palette.border}`,
                      borderRadius: 12, padding: 14,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                      <Layers size={14} color={palette.purple} />
                      <input
                        value={m.titulo}
                        onChange={(e) => updateModulo(mIdx, { titulo: e.target.value })}
                        placeholder={`Módulo ${mIdx + 1}`}
                        style={{
                          flex: 1, background: "transparent",
                          border: "none", borderBottom: `1px solid ${moduloInvalido ? "#F2596B" : palette.border}`,
                          color: palette.textPrimary, fontSize: 13.5, fontWeight: 600,
                          padding: "4px 2px", outline: "none", fontFamily: "'Space Grotesk',sans-serif",
                        }}
                      />
                      <RequiredMark />
                      {novoTreino.modulos.length > 1 && (
                        <>
                          <button type="button" onClick={() => moverModulo(mIdx, -1)} disabled={mIdx === 0} title="Subir módulo" aria-label="Subir módulo"
                            style={{ background: "transparent", border: "none", color: palette.textFaint, cursor: mIdx === 0 ? "not-allowed" : "pointer", opacity: mIdx === 0 ? 0.3 : 1, padding: 2 }}>
                            <ArrowUp size={15} />
                          </button>
                          <button type="button" onClick={() => moverModulo(mIdx, 1)} disabled={mIdx === novoTreino.modulos.length - 1} title="Descer módulo" aria-label="Descer módulo"
                            style={{ background: "transparent", border: "none", color: palette.textFaint, cursor: mIdx === novoTreino.modulos.length - 1 ? "not-allowed" : "pointer", opacity: mIdx === novoTreino.modulos.length - 1 ? 0.3 : 1, padding: 2 }}>
                            <ArrowDown size={15} />
                          </button>
                        </>
                      )}
                      {novoTreino.modulos.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeModulo(mIdx)}
                          style={{ background: "transparent", border: "none", color: palette.textFaint, cursor: "pointer", padding: 2 }}
                          aria-label="Remover módulo"
                        >
                          <X size={15} />
                        </button>
                      )}
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                      <div
                        style={{
                          width: 68, height: 44, borderRadius: 8,
                          background: m.imagem ? `url(${m.imagem}) center/cover` : "rgba(148,163,205,0.08)",
                          border: `1px dashed ${palette.border}`,
                          display: "flex", alignItems: "center", justifyContent: "center",
                          flexShrink: 0, color: palette.textFaint,
                        }}
                      >
                        {!m.imagem && <FileText size={16} />}
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1, minWidth: 0 }}>
                        <span style={{ fontSize: 11, color: palette.textMuted }}>Imagem do módulo (opcional)</span>
                        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                          <label
                            style={{
                              display: "inline-flex", alignItems: "center", gap: 5,
                              background: "transparent", border: `1px solid ${palette.border}`,
                              color: palette.textPrimary, padding: "5px 10px", borderRadius: 7,
                              fontSize: 11.5, cursor: "pointer",
                            }}
                          >
                            <PlusCircle size={12} color={palette.cyan} />
                            {m.imagem ? "Trocar imagem" : "Enviar imagem"}
                            <input
                              type="file"
                              accept="image/*"
                              style={{ display: "none" }}
                              onChange={(e) => {
                                const file = e.target.files && e.target.files[0];
                                if (!file) return;
                                const reader = new FileReader();
                                reader.onload = () => updateModulo(mIdx, { imagem: String(reader.result || "") });
                                reader.readAsDataURL(file);
                              }}
                            />
                          </label>
                          {m.imagem && (
                            <button
                              type="button"
                              onClick={() => updateModulo(mIdx, { imagem: "" })}
                              style={{
                                background: "transparent", border: "none", color: palette.textFaint,
                                fontSize: 11.5, cursor: "pointer", padding: "5px 6px",
                              }}
                            >
                              Remover
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div style={{ marginBottom: 12, padding: "10px 12px", background: palette.bgCard, border: `1px solid ${palette.border}`, borderRadius: 9 }}>
                      <LessonMaterialsEditor
                        titulo="Materiais do módulo"
                        descricao="Aparecem em “Materiais da aula” em todas as aulas deste módulo."
                        materiais={m.materiais ?? []}
                        onChange={(materiais) => updateModulo(mIdx, { materiais })}
                      />
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {m.itens.map((it, iIdx) => {
                        const tipoInvalido = tentouSalvarTreino && it.titulo.trim().length === 0;
                        const textoInvalido = tentouSalvarTreino && it.tipo === "texto" && it.texto.trim().length === 0;
                        const TipoIcon = tiposConteudo.find((t) => t.value === it.tipo)?.icon || BookOpen;
                        return (
                          <div
                            key={iIdx}
                            style={{
                              background: palette.bgCard, border: `1px solid ${palette.border}`,
                              borderRadius: 9, padding: 10,
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 6, color: palette.textMuted, fontSize: 11 }}>
                                <TipoIcon size={12} color={palette.cyan} />
                                <span>Item {iIdx + 1}</span>
                              </div>
                              {m.itens.length > 1 && (
                                <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
                                  <button type="button" onClick={() => moverItem(mIdx, iIdx, -1)} disabled={iIdx === 0} title="Subir item" aria-label="Subir item"
                                    style={{ background: "transparent", border: "none", color: palette.textFaint, cursor: iIdx === 0 ? "not-allowed" : "pointer", opacity: iIdx === 0 ? 0.3 : 1, padding: 2 }}>
                                    <ArrowUp size={13} />
                                  </button>
                                  <button type="button" onClick={() => moverItem(mIdx, iIdx, 1)} disabled={iIdx === m.itens.length - 1} title="Descer item" aria-label="Descer item"
                                    style={{ background: "transparent", border: "none", color: palette.textFaint, cursor: iIdx === m.itens.length - 1 ? "not-allowed" : "pointer", opacity: iIdx === m.itens.length - 1 ? 0.3 : 1, padding: 2 }}>
                                    <ArrowDown size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removeItem(mIdx, iIdx)}
                                    style={{ background: "transparent", border: "none", color: palette.textFaint, cursor: "pointer", padding: 2 }}
                                    aria-label="Remover item"
                                  >
                                    <X size={13} />
                                  </button>
                                </div>
                              )}
                            </div>
                            <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
                              <select
                                value={it.tipo}
                                onChange={(e) => updateItem(mIdx, iIdx, { tipo: e.target.value })}
                                style={{
                                  width: 120, background: palette.bgPanel, border: `1px solid ${palette.border}`,
                                  borderRadius: 7, padding: "7px 8px", color: palette.textPrimary, fontSize: 12, outline: "none",
                                }}
                              >
                                {tiposConteudo.filter((t) => !t.oculto || t.value === it.tipo).map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                              </select>
                              <input
                                value={it.titulo}
                                onChange={(e) => updateItem(mIdx, iIdx, { titulo: e.target.value })}
                                placeholder="Título do item"
                                style={{
                                  flex: 1, background: palette.bgPanel,
                                  border: `1px solid ${tipoInvalido ? "#F2596B" : palette.border}`,
                                  borderRadius: 7, padding: "7px 8px", color: palette.textPrimary, fontSize: 12, outline: "none",
                                }}
                              />
                              <span style={{ alignSelf: "center" }}><RequiredMark /></span>
                            </div>
                            {it.tipo === "texto" ? (
                              <>
                                <div style={{ fontSize: 11, color: palette.textMuted, marginBottom: 4 }}>Conteúdo do texto<RequiredMark /></div>
                                <textarea
                                  value={it.texto}
                                  onChange={(e) => updateItem(mIdx, iIdx, { texto: e.target.value })}
                                  placeholder={"## Título da seção\n\nTexto do conteúdo. Use **negrito**, *itálico* e [links](https://...).\n\n- item de lista\n- outro item"}
                                  rows={10}
                                  style={{
                                    width: "100%", background: palette.bgPanel,
                                    border: `1px solid ${textoInvalido ? "#F2596B" : palette.border}`,
                                    borderRadius: 7, padding: "8px 10px", color: palette.textPrimary, fontSize: 12,
                                    outline: "none", resize: "vertical", fontFamily: "inherit", lineHeight: 1.5,
                                  }}
                                />
                                <div style={{ marginTop: 4, color: palette.textFaint, fontSize: 10.5 }}>
                                  O aluno vê numa tela de leitura. Formatação: # título, ## subtítulo, **negrito**, *itálico*, - lista, 1. lista numerada, &gt; destaque, ``` código, [link](url), ![imagem](url).
                                </div>
                              </>
                            ) : it.tipo === "quiz" ? (
                              quizzesDoTreino.length ? (
                                <select
                                  value={it.quizId ?? ""}
                                  onChange={(e) => updateItem(mIdx, iIdx, { quizId: e.target.value })}
                                  style={{
                                    width: "100%", background: palette.bgPanel, border: `1px solid ${palette.border}`,
                                    borderRadius: 7, padding: "7px 8px", color: palette.textPrimary, fontSize: 12, outline: "none",
                                  }}
                                >
                                  <option value="">Selecione o quiz</option>
                                  {quizzesDoTreino.map((q) => (
                                    <option key={q.id} value={q.id}>
                                      {q.titulo} · {q.perguntas.length} pergunta(s){q.status === "rascunho" ? " · rascunho" : ""}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <div style={{ padding: "8px 10px", borderRadius: 7, background: palette.bgPanel, border: `1px dashed ${palette.border}`, color: palette.textMuted, fontSize: 11.5, lineHeight: 1.5 }}>
                                  {editandoTreinoIdx === null
                                    ? "Salve o treinamento, crie o quiz em Treinamentos → Quizzes escolhendo este treinamento e depois volte aqui para selecioná-lo."
                                    : "Nenhum quiz criado para este treinamento. Crie em Treinamentos → Quizzes e depois selecione aqui."}
                                </div>
                              )
                            ) : (
                              <>
                                <input
                                  value={it.url}
                                  onChange={(e) => updateItem(mIdx, iIdx, { url: e.target.value, duracaoSegundos: 0 })}
                                  placeholder={
                                    it.tipo === "video" ? "URL do vídeo (YouTube)" :
                                    it.tipo === "doc" ? "Link do Google Drive, Slides ou PDF (compartilhado)" :
                                    "URL da aula (opcional)"
                                  }
                                  style={{
                                    width: "100%", background: palette.bgPanel, border: `1px solid ${palette.border}`,
                                    borderRadius: 7, padding: "7px 8px", color: palette.textPrimary, fontSize: 12, outline: "none",
                                  }}
                                />
                                {it.tipo === "video" && it.url.trim() && (
                                  <div style={{ marginTop: 4, fontSize: 10.5, color: palette.textFaint }}>
                                    {(it.duracaoSegundos || 0) > 0
                                      ? `Duração do vídeo: ${formatSeconds(it.duracaoSegundos)}`
                                      : !youtubeId(it.url) ? "Só vídeos do YouTube têm a duração lida automaticamente."
                                      : medicaoVideo[youtubeId(it.url)] === "falhou" ? "Não foi possível ler a duração (vídeo privado ou indisponível?)."
                                      : "Lendo a duração do vídeo..."}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => addItem(mIdx)}
                        style={{
                          display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
                          background: "transparent", border: `1px dashed ${palette.border}`,
                          color: palette.textMuted, padding: "6px 10px", borderRadius: 8,
                          fontSize: 11.5, cursor: "pointer",
                        }}
                      >
                        <PlusCircle size={12} /> Adicionar conteúdo
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ minHeight: 18, marginBottom: 10 }}>
              {tentouSalvarTreino && !podeSalvarTreino && (
                <span style={{ fontSize: 11.5, color: "#F2596B" }}>
                  Preencha o título e a duração do treinamento, o nome de cada módulo e o título/texto de cada conteúdo.
                </span>
              )}
            </div>


            <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
              <button className="nexa-btn-ghost" style={{ flex: 1, justifyContent: "center" }} onClick={resetTreinoModal}>Cancelar</button>
              <button
                className="nexa-btn-primary"
                style={{ flex: 1, justifyContent: "center", opacity: podeSalvarTreino ? 1 : 0.5, cursor: podeSalvarTreino ? "pointer" : "not-allowed" }}
                onClick={salvarTreinamento}
                disabled={salvandoTreino}
              >
                {salvandoTreino ? "Salvando..." : editandoTreinoIdx !== null ? "Salvar alterações" : "Cadastrar treinamento"}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
