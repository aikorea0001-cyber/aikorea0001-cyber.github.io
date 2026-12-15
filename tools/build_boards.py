#!/usr/bin/env python3
"""공지사항·뉴스 게시판 정적 페이지 생성기.

관리자 페이지(/admin, Sveltia CMS)에서 작성한 글(content/notice/*.md, content/news/*.md)을
옛 RankUp 게시판에서 내보낸 정적 HTML과 같은 모양으로 만든다.

- 옛 글(공지 47~75, 뉴스 18~36)은 상세 페이지를 그대로 두고, 목록 정보만
  _data/boards/{board}_legacy.json 에서 읽는다(처음 한 번 --extract-legacy 로 추출).
- 새 글은 _data/boards/ids.json 에 글 번호를 고정 저장한다(삭제돼도 번호 재사용 안 함).
- 국문/영문 목록(1, 2, 3… 쪽), 모든 상세 페이지 아래 목록, 이전/다음글, sitemap.xml 을 갱신한다.
- 바뀐 내용이 없으면 파일을 건드리지 않는다(각 줄의 CRLF/LF 그대로 유지).

사용법:
  python tools/build_boards.py                 # 생성
  python tools/build_boards.py --extract-legacy  # 옛 목록 데이터 다시 추출(보통 필요 없음)
"""
from __future__ import annotations

import datetime as _dt
import html
import json
import re
import sys
from pathlib import Path
from urllib.parse import quote, unquote

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "_data" / "boards"
SITE = "https://www.aik.co.kr"
PER_PAGE = 15

BOARDS = {
    "notice": {
        "template_no": 75,
        "pinned_ko": "<b>공지</b>",
        "pinned_en": "<b>Notice</b>",
        # 뉴스 1쪽과 똑같은 사본 페이지(게시판 첫 화면). 없으면 빈 목록.
        "page1_copies_ko": [],
        "page1_copies_en": [],
    },
    "news": {
        "template_no": 36,
        "pinned_ko": "<b>공지</b>",
        "pinned_en": "<b>Notice</b>",
        "page1_copies_ko": ["board/index.html"],
        "page1_copies_en": ["en/board/index.html"],
    },
}

# 영문 목록의 작성자 표기(없으면 국문 그대로)
AUTHOR_EN = {
    "경영지원부": "Mgmt. Support",
    "인사총무팀": "HR & GA",
    "재무관리부": "Finance",
    "에이아이코리아": "AI KOREA",
    "홍보팀": "PR",
}

ROW_RE = re.compile(
    r"<tr height=\"40\" align=\"center\"( class='notice')?>\s*"
    r"<td class='border'>(.*?)</td>\s*"
    r"<td align=\"left\" nowrap><font color=\"#323232\">(<b>)?(<img [^>]*icon_file\.gif[^>]*> )?"
    r"<a href=\"([^\"]+)\">(.*?)</a>(?:</b>)?</font></td>\s*"
    r"<td>(.*?)</td>\s*<td>(.*?)</td>\s*<td>(.*?)</td>\s*</tr>",
    re.S,
)
TBODY_RE = re.compile(
    r"(<tbody id=\"div_article_contents\" class=\"table_bgcolor\">\r?\n[\t ]*)(.*?)([\t ]*</tbody>)", re.S
)
PAGING_RE = re.compile(r"(<div id=\"paging\">.*?<span class='num'>)(.*?)(</span>)", re.S)
PN_BLOCK_RE = re.compile(
    r"(<!-- 이전/다음글 -->.*?<tr><td height=\"5\" colspan=\"2\"></td></tr>\r?\n)(.*?)"
    r"([\t ]*<tr><td height=\"5\" colspan=\"2\"></td></tr>)",
    re.S,
)
PN_ITEM_RE = re.compile(
    r"<span class=\"reply_pn\">(이전글|다음글)</span></td>\s*<td>&nbsp;<a href=\"([^\"]+)\">(.*?)</a></td>", re.S
)
NO_RE = re.compile(r"_no-(\d+)\.html")


# ---------------------------------------------------------------- 파일 입출력
def read(path: Path) -> str:
    with open(path, "r", encoding="utf-8", newline="") as f:
        return f.read()


CHANGED: list[str] = []
VIEWS: dict[str, dict[str, str]] = {}


def rel(path: Path) -> str:
    return str(path.relative_to(ROOT)).replace("\\", "/")


VIEWS_TAG = '<script defer src="/design/skin/board-views.js"></script>'


def write(path: Path, text: str) -> None:
    # 게시판 페이지에는 조회수 스크립트를 넣는다
    if path.suffix == ".html" and VIEWS_TAG not in text and "</body>" in text:
        i = text.rindex("</body>")
        text = text[:i] + VIEWS_TAG + "\n" + text[i:]
    if path.exists() and read(path) == text:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text)
    CHANGED.append(rel(path))


def esc(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def list_name(board: str, page: int) -> str:
    return f"index__id-{board}.html" if page == 1 else f"index__id-{board}_page-{page}.html"


def detail_name(board: str, no: int) -> str:
    return f"index__id-{board}_no-{no}.html"


# ---------------------------------------------------------------- 옛 글 추출
def parse_rows(text: str) -> list[dict]:
    m = TBODY_RE.search(text)
    if not m:
        return []
    rows = []
    for r in ROW_RE.finditer(m.group(2)):
        cls, num, _b, icon, href, title, author, views, date = r.groups()
        rows.append(
            {
                "no": int(NO_RE.search(href).group(1)),
                "pinned": bool(cls),
                "num": num,
                "has_file": bool(icon),
                "href": href,
                "title": title,
                "author": author,
                "views": views,
                "date": date,
            }
        )
    return rows


def parse_pn(text: str) -> list[list]:
    m = PN_BLOCK_RE.search(text)
    if not m:
        return []
    return [[lab, int(NO_RE.search(h).group(1)), t] for lab, h, t in PN_ITEM_RE.findall(m.group(2))]


def extract_legacy() -> None:
    DATA.mkdir(parents=True, exist_ok=True)
    for board in BOARDS:
        posts: list[dict] = []
        page = 1
        while (ROOT / "board" / list_name(board, page)).exists():
            ko = parse_rows(read(ROOT / "board" / list_name(board, page)))
            en = {r["no"]: r for r in parse_rows(read(ROOT / "en" / "board" / list_name(board, page)))}
            for r in ko:
                e = en.get(r["no"], {})
                posts.append(
                    {
                        "no": r["no"],
                        "title": r["title"],
                        "title_en": e.get("title", r["title"]),
                        "author": r["author"],
                        "author_en": e.get("author", r["author"]),
                        "views": r["views"],
                        "date": r["date"],
                        "has_file": r["has_file"],
                        "pinned": r["pinned"],
                    }
                )
            page += 1
        for p in posts:
            f = ROOT / "board" / detail_name(board, p["no"])
            p["prev_next"] = parse_pn(read(f)) if f.exists() else []
        # 파일마다 적혀 있던 조회수(사본마다 조금씩 다름)를 그대로 보존
        snap = {}
        files = list((ROOT / "board").glob(f"index__id-{board}*.html")) + list((ROOT / "en" / "board").glob(f"index__id-{board}*.html"))
        files += [ROOT / c for c in BOARDS[board]["page1_copies_ko"] + BOARDS[board]["page1_copies_en"]]
        for f in sorted(files):
            rows = parse_rows(read(f))
            if rows:
                snap[rel(f)] = {str(r["no"]): r["views"] for r in rows}
        (DATA / f"{board}_views.json").write_text(json.dumps(snap, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8", newline="\n")
        out = DATA / f"{board}_legacy.json"
        out.write_text(json.dumps(posts, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
        print(f"{out.relative_to(ROOT)}: {len(posts)}건")


# ---------------------------------------------------------------- 새 글 읽기
# 예전 게시글(에디터 작성본)과 같은 모양: 돋움 10pt, 양쪽 맞춤, 문단 사이 한 줄 띄움, 맨 위 "- " 요약줄은 굵게
BODY_FONT = "font-family:돋움,dotum,sans-serif;font-size:10pt;line-height:1.7;"
P_STYLE = BODY_FONT + "margin:0 0 1.2em;text-align:justify;word-break:keep-all;"
LEAD_STYLE = BODY_FONT + "margin:0;font-weight:bold;word-break:keep-all;"


def style_body(html: str) -> str:
    parts = re.split(r"(<p>.*?</p>)", html, flags=re.S)
    paras = [i for i, x in enumerate(parts) if x.startswith("<p>")]
    # 글 맨 앞에서 연달아 나오는 "- ..." 문단 = 요약줄
    lead = []
    for i in paras:
        if re.match(r"<p>\s*[-–·•]\s", parts[i]) and parts[i].count("<br") == 0:
            lead.append(i)
        else:
            break
    for i in paras:
        style = LEAD_STYLE if i in lead else P_STYLE
        if lead and i == lead[-1]:
            style = style.replace("margin:0;", "margin:0 0 1.2em;")
        parts[i] = f'<p style="{style}">' + parts[i][3:]
    html = "".join(parts)
    # 목록·제목도 같은 글꼴로
    html = re.sub(r"<(ul|ol)>", lambda m: f'<{m.group(1)} style="{BODY_FONT}margin:0 0 1.2em 1.5em;">', html)
    html = re.sub(r"<li>", f'<li style="{BODY_FONT}">', html)
    html = re.sub(r"<h([1-6])>", lambda m: f'<h{m.group(1)} style="font-family:돋움,dotum,sans-serif;font-size:11pt;font-weight:bold;margin:0 0 0.8em;">', html)
    return html


def load_content(board: str) -> list[dict]:
    folder = ROOT / "content" / board
    files = sorted(folder.glob("*.md")) if folder.exists() else []
    if not files:
        return []
    import markdown  # pip install markdown
    import yaml  # pip install pyyaml

    posts = []
    for f in files:
        raw = f.read_text(encoding="utf-8-sig")
        meta, body = {}, raw
        m = re.match(r"^---\s*\r?\n(.*?)\r?\n---\s*(?:\r?\n|$)(.*)$", raw, re.S)
        if m:
            meta = yaml.safe_load(m.group(1)) or {}
            body = m.group(2)
        title = str(meta.get("title") or f.stem).strip()
        d = meta.get("date")
        if isinstance(d, (_dt.date, _dt.datetime)):
            date = d.strftime("%Y-%m-%d")
        else:
            mm = re.match(r"\s*(\d{4})-(\d{1,2})-(\d{1,2})", str(d or ""))
            date = f"{mm.group(1)}-{int(mm.group(2)):02d}-{int(mm.group(3)):02d}" if mm else _dt.date.today().isoformat()
        atts = meta.get("attachments") or []
        if isinstance(atts, str):
            atts = [atts]
        atts = [a if isinstance(a, str) else (a.get("file") or "") for a in atts]
        body_html = markdown.markdown(body, extensions=["extra", "sane_lists", "nl2br"])
        # 본문 사진이 화면 폭을 넘지 않게
        body_html = re.sub(r"<img (?![^>]*style=)", '<img style="max-width:100%;height:auto;" ', body_html)
        body_html = style_body(body_html)
        author = str(meta.get("author") or "").strip() or ("경영지원부" if board == "notice" else "에이아이코리아")
        title_en = str(meta.get("title_en") or "").strip()
        posts.append(
            {
                "key": f.stem,
                "title": esc(title),
                "title_text": title,
                "title_en": esc(title_en) if title_en else esc(title),
                "author": esc(author),
                "author_en": esc(AUTHOR_EN.get(author, author)),
                "views": "-",
                "date": date,
                "pinned": bool(meta.get("pinned")) if board == "notice" else False,
                "attachments": [a for a in atts if a],
                "has_file": any(atts),
                "body_html": body_html,
                "legacy": False,
            }
        )
    return posts


# ---------------------------------------------------------------- 정렬·번호
def merge(legacy: list[dict], new: list[dict]) -> list[dict]:
    """옛 글 순서는 그대로 두고, 새 글을 날짜 기준으로 끼워 넣는다."""
    new = sorted(new, key=lambda p: (p["date"], p["no"]), reverse=True)
    out, i, j = [], 0, 0
    while i < len(legacy) or j < len(new):
        if j < len(new) and (i >= len(legacy) or new[j]["date"] >= legacy[i]["date"]):
            out.append(new[j]); j += 1
        else:
            out.append(legacy[i]); i += 1
    return out


def ordered_posts(board: str, legacy: list[dict], new: list[dict]) -> list[dict]:
    pinned = merge([p for p in legacy if p["pinned"]], [p for p in new if p["pinned"]])
    normal = merge([p for p in legacy if not p["pinned"]], [p for p in new if not p["pinned"]])
    for k, p in enumerate(normal):
        p["num"] = str(len(normal) - k)
    for p in pinned:
        p["num"] = None
    return pinned + normal


# ---------------------------------------------------------------- 렌더링
def render_row(board: str, p: dict, lang: str, views: str, current: int | None = None) -> str:
    pre = "../" if lang == "ko" else "../../"
    href = detail_name(board, p["no"]) if lang == "ko" else "../../board/" + detail_name(board, p["no"])
    title = p["title"] if lang == "ko" else p["title_en"]
    author = p["author"] if lang == "ko" else p["author_en"]
    if p["num"] is None:
        cls, num, b, eb = " class='notice'", BOARDS[board]["pinned_" + lang], "<b>", "</b>"
    else:
        cls, num, b, eb = "", p["num"], "", ""
        if p["no"] == current:  # 상세 페이지 아래 목록에서 지금 보는 글 표시
            num = "<b style='color:black'>☞</b>"
    icon = f"<img alt=\"\" src='{pre}rankup_module/rankup_board/icon/icon_file.gif' align='absmillde'> " if p["has_file"] else ""
    return (
        f"<tr height=\"40\" align=\"center\"{cls}>\n"
        f"\t<td class='border'>{num}</td>\n"
        f"\t\n"
        f"\t<td align=\"left\" nowrap><font color=\"#323232\">{b}{icon}<a href=\"{href}\">{title}</a>{eb}</font></td>\n"
        f"\t<td>{author}</td>\n"
        f"\t\n"
        f"\t\n"
        f"\t<td>{views}</td>\n"
        f"\t<td>{p['date']}</td>\n"
        f"</tr>\n"
        f"<tr height=\"1\">\n"
        f"\t<td bgcolor=\"#ebebeb\" colspan=\"10\"></td>\n"
        f"</tr>"
    )


def replace_tbody(text: str, board: str, posts: list[dict], lang: str, current: int | None = None, path: Path | None = None) -> tuple[str, bool]:
    m = TBODY_RE.search(text)
    if not m:
        raise RuntimeError("div_article_contents 없음")
    old = m.group(2)
    # 같은 파일에 적혀 있던 조회수를 우선 사용(옛 사본마다 숫자가 조금씩 다름)
    seen = {r["no"]: r["views"] for r in parse_rows(text)}
    if path is not None:
        seen.update({int(k): v for k, v in VIEWS.get(rel(path), {}).items()})
    eol = "\r\n" if "\r\n" in old else "\n"
    new = "".join(render_row(board, p, lang, seen.get(p["no"], p["views"]), current) for p in posts)
    new = new.replace("\n", eol)
    if new == old:
        return text, False
    return text[: m.start(2)] + new + text[m.end(2):], True


def render_paging(board: str, current: int | None, npages: int) -> str:
    parts = []
    for k in range(1, npages + 1):
        parts.append(f"<font class='on'>{k}</font>" if k == current else f"<a href='{list_name(board, k)}'>{k}</a>")
    return " | ".join(parts)


def replace_paging(text: str, inner: str) -> str:
    m = PAGING_RE.search(text)
    if not m:
        return text
    return text[: m.start(2)] + inner + text[m.end(2):]


def render_pn(items: list[list], board: str) -> str:
    out = []
    for lab, no, title in items:
        icon = "icon_prev.gif" if lab == "이전글" else "icon_next.gif"
        out.append(
            "\t\t\t\t<tr>\n"
            f"\t\t\t\t\t<td width=\"80\" style=\"white-space:nowrap\">&nbsp;<img alt=\"\" align=\"absmiddle\" "
            f"src=\"../rankup_module/rankup_board/skin/board/color/basic/{icon}\"> <span class=\"reply_pn\">{lab}</span></td>\n"
            f"\t\t\t\t\t<td>&nbsp;<a href=\"{detail_name(board, no)}\">{title}</a></td>\n"
            "\t\t\t\t</tr>\n"
        )
    return "".join(out)


def replace_pn(text: str, board: str, items: list[list]) -> str:
    if parse_pn(text) == items:
        return text
    m = PN_BLOCK_RE.search(text)
    if not m:
        return text
    return text[: m.start(2)] + render_pn(items, board) + text[m.end(2):]


def desired_pn(order: list[dict], idx: int) -> list[list]:
    p = order[idx]
    before = order[idx - 1] if idx > 0 else None
    after = order[idx + 1] if idx + 1 < len(order) else None
    if p["legacy"]:
        items = {lab: [lab, no, t] for lab, no, t in p.get("prev_next", [])}
        if before is not None and not before["legacy"]:
            items["이전글"] = ["이전글", before["no"], before["title"]]
        if after is not None and not after["legacy"]:
            items["다음글"] = ["다음글", after["no"], after["title"]]
        return [items[k] for k in ("이전글", "다음글") if k in items]
    items = []
    if before is not None:
        items.append(["이전글", before["no"], before["title"]])
    if after is not None:
        items.append(["다음글", after["no"], after["title"]])
    return items


def size_label(n: int) -> str:
    return f"({max(n / 1024, 0.1):.1f}KB)" if n < 1024 * 1024 else f"({n / 1024 / 1024:.1f}MB)"


def attachment_row(p: dict) -> str:
    links = []
    for url in p["attachments"]:
        path = unquote(url.split("?")[0])
        rel = path.lstrip("/")
        f = ROOT / rel
        size = size_label(f.stat().st_size) if f.exists() else ""
        if rel.startswith("board/"):
            href = rel[len("board/"):]
        else:
            href = "../" + rel
        name = html.escape(Path(path).name, quote=False)
        links.append(
            f"<span class='colA'><a href='{quote(href, safe='/')}' download>{name}</a></span>"
            f"<span class='colB'>{size}</span>"
        )
    return (
        "\t\t\t\t\t\t\t\t\t\t\t<tr>\n"
        "\t\t\t\t\t\t\t\t\t\t\t\t<td colspan=\"2\">\n"
        "\t\t\t\t\t\t\t\t\t\t\t\t\t<table width=\"100%\" cellspacing=\"0\" cellpadding=\"0\">\n"
        "\t\t\t\t\t\t\t\t\t\t\t\t\t\t<tr valign=\"top\">\n"
        "\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t<td width=\"60\" style=\"padding-top:2px\"><font class=\"view_text\">첨부파일:</font></td>\n"
        f"\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t<td id=\"div_download\">{'<br />'.join(links)}</td>\n"
        "\t\t\t\t\t\t\t\t\t\t\t\t\t\t</tr>\n"
        "\t\t\t\t\t\t\t\t\t\t\t\t\t</table>\n"
        "\t\t\t\t\t\t\t\t\t\t\t\t</td>\n"
        "\t\t\t\t\t\t\t\t\t\t\t</tr>\n"
    )


def build_detail_from_template(board: str, tpl: str, p: dict) -> str:
    t = tpl
    no = p["no"]
    url = f"{SITE}/board/{detail_name(board, no)}"
    plain = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", p["body_html"]))).strip()
    m = re.search(r"<title>(.*?)</title>", t)
    base_title = m.group(1) if m else "에이아이코리아"
    full_title = f"{p['title']} | {base_title}"
    if plain:
        desc = esc(plain[:150] + ("…" if len(plain) > 150 else ""))
    else:
        desc = re.search(r'<meta name="description" content="([^"]*)"', t).group(1)
    t = re.sub(r"<title>.*?</title>", lambda _: f"<title>{full_title}</title>", t, count=1)
    t = re.sub(r'(<meta property="og:title" content=")[^"]*(")', lambda m_: m_.group(1) + full_title + m_.group(2), t, count=1)
    t = re.sub(r'(<meta name="description" content=")[^"]*(")', lambda m_: m_.group(1) + desc + m_.group(2), t, count=1)
    t = re.sub(r'(<meta property="og:description" content=")[^"]*(")', lambda m_: m_.group(1) + desc + m_.group(2), t, count=1)
    t = re.sub(r'(<meta property="og:url" content=")[^"]*(")', lambda m_: m_.group(1) + url + m_.group(2), t, count=1)
    t = re.sub(r'(<link rel="canonical" href=")[^"]*(")', lambda m_: m_.group(1) + url + m_.group(2), t, count=1)
    t = re.sub(r'rankup_board\.no = "\d+";', f'rankup_board.no = "{no}";', t, count=1)
    t = re.sub(r'(<td class="Form_left2">).*?(</td>)', lambda m_: m_.group(1) + p["title"] + m_.group(2), t, count=1, flags=re.S)
    t = re.sub(
        r'(<td><font class="view_text">작성자:</font> ).*?(</td>)', lambda m_: m_.group(1) + p["author"] + m_.group(2), t, count=1
    )
    # 새 글은 조회수가 없으므로 조회 표시를 뺀다
    t = re.sub(r'<font class="view_text">조회:</font> [\d,]+\s*', "", t, count=1)
    t = re.sub(
        r'(<font class="view_text">등록일:</font> )[\d-]+', lambda m_: m_.group(1) + p["date"], t, count=1
    )
    # 첨부파일 줄: 템플릿에 있는 줄을 지우고 필요하면 새로 넣는다
    t = re.sub(
        r"[\t ]*<tr>\s*<td colspan=\"2\">\s*<table width=\"100%\" cellspacing=\"0\" cellpadding=\"0\">.*?div_download.*?</table>\s*</td>\s*</tr>\r?\n",
        "",
        t,
        count=1,
        flags=re.S,
    )
    if p["attachments"]:
        m = re.search(r"<font class=\"view_text\">등록일:</font>.*?</tr>\r?\n", t, re.S)
        t = t[: m.end()] + attachment_row(p) + t[m.end():]
    body = html.escape(p["body_html"], quote=False)
    t = re.sub(
        r'(<textarea id="tmp_content" name="tmp_content" style="display:none;">).*?(</textarea>)',
        lambda m_: m_.group(1) + body + m_.group(2),
        t,
        count=1,
        flags=re.S,
    )
    return t


# ---------------------------------------------------------------- 메인
def main() -> int:
    if "--extract-legacy" in sys.argv:
        extract_legacy()
        return 0

    ids_path = DATA / "ids.json"
    ids = json.loads(ids_path.read_text(encoding="utf-8")) if ids_path.exists() else {}
    sitemap_new: dict[str, list[int]] = {}
    legacy_nos: dict[str, set[int]] = {}

    for board, cfg in BOARDS.items():
        legacy = json.loads((DATA / f"{board}_legacy.json").read_text(encoding="utf-8"))
        vpath = DATA / f"{board}_views.json"
        if vpath.exists():
            VIEWS.update(json.loads(vpath.read_text(encoding="utf-8")))
        for p in legacy:
            p["legacy"] = True
        legacy_max = max(p["no"] for p in legacy)
        legacy_nos[board] = {p["no"] for p in legacy}
        b_ids = ids.setdefault(board, {"next": legacy_max + 1, "posts": {}})
        b_ids["next"] = max(b_ids.get("next", 0), legacy_max + 1)

        new = load_content(board)
        keys = {p["key"] for p in new}
        for p in sorted(new, key=lambda p: (p["date"], p["key"])):
            if p["key"] not in b_ids["posts"]:
                b_ids["posts"][p["key"]] = b_ids["next"]
                b_ids["next"] += 1
            p["no"] = b_ids["posts"][p["key"]]
        b_ids["posts"] = {k: v for k, v in sorted(b_ids["posts"].items(), key=lambda kv: kv[1]) if k in keys}

        order = ordered_posts(board, legacy, new)
        npages = max(1, -(-len(order) // PER_PAGE))
        pages = [order[i * PER_PAGE:(i + 1) * PER_PAGE] for i in range(npages)]

        # 목록 페이지(국문·영문)
        for lang, base in (("ko", ROOT / "board"), ("en", ROOT / "en" / "board")):
            for k in range(1, npages + 1):
                path = base / list_name(board, k)
                if path.exists():
                    text = read(path)
                else:
                    tpl = read(base / list_name(board, 2))
                    text = tpl.replace(list_name(board, 2), list_name(board, k))
                text, _ = replace_tbody(text, board, pages[k - 1], lang, path=path)
                text = replace_paging(text, render_paging(board, k, npages))
                write(path, text)
            for copy in cfg[f"page1_copies_{lang}"]:
                path = ROOT / copy
                if path.exists():
                    text, _ = replace_tbody(read(path), board, pages[0], lang, path=path)
                    write(path, replace_paging(text, render_paging(board, 1, npages)))
            # 남는 3쪽 이후 파일 정리
            k = npages + 1
            while True:
                extra = base / list_name(board, k)
                if k >= 3 and extra.exists():
                    extra.unlink()
                    CHANGED.append(f"(삭제) {extra.relative_to(ROOT)}")
                elif k >= 3:
                    break
                k += 1

        # 상세 페이지
        tpl = read(ROOT / "board" / detail_name(board, cfg["template_no"]))
        for idx, p in enumerate(order):
            path = ROOT / "board" / detail_name(board, p["no"])
            if p["legacy"]:
                if not path.exists():
                    continue
                text = read(path)
            else:
                text = build_detail_from_template(board, tpl, p)
                if path.exists():  # 이전에 만든 파일의 조회수 표기 등을 유지하기 위해 tbody 비교 기준으로 사용
                    old = read(path)
                    m_old, m_new = TBODY_RE.search(old), TBODY_RE.search(text)
                    text = text[: m_new.start(2)] + m_old.group(2) + text[m_new.end(2):]
            text, changed = replace_tbody(text, board, pages[0], "ko", p["no"], path)
            if changed or not p["legacy"]:
                text = replace_paging(text, render_paging(board, 1, npages))
            text = replace_pn(text, board, desired_pn(order, idx))
            write(path, text)

        # 지운 글의 상세 페이지 삭제
        live = {p["no"] for p in order}
        for f in (ROOT / "board").glob(f"index__id-{board}_no-*.html"):
            n = int(NO_RE.search(f.name).group(1))
            if n > legacy_max and n not in live:
                f.unlink()
                CHANGED.append(f"(삭제) {f.relative_to(ROOT)}")

        sitemap_new[board] = sorted((p["no"] for p in new), reverse=True)

    # sitemap.xml
    sm_path = ROOT / "sitemap.xml"
    sm = read(sm_path)
    for board, nos in sitemap_new.items():
        line_re = re.compile(rf"[ \t]*<url><loc>{re.escape(SITE)}/board/index__id-{board}_no-(\d+)\.html</loc></url>\r?\n")
        sm = line_re.sub(lambda m: m.group(0) if int(m.group(1)) in legacy_nos[board] else "", sm)
        if nos:
            m = line_re.search(sm)
            add = "".join(f"  <url><loc>{SITE}/board/{detail_name(board, n)}</loc></url>\n" for n in nos)
            pos = m.start() if m else sm.index("</urlset>")
            sm = sm[:pos] + add + sm[pos:]
    write(sm_path, sm)

    DATA.mkdir(parents=True, exist_ok=True)
    write(ids_path, json.dumps(ids, ensure_ascii=False, indent=1) + "\n")

    if CHANGED:
        print("바뀐 파일:")
        for c in CHANGED:
            print("  " + c)
    else:
        print("바뀐 파일 없음")
    return 0


if __name__ == "__main__":
    sys.exit(main())
