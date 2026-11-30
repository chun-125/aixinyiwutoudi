import sys, os, zipfile
import docx
from docx import Document

src = r"C:\Users\86153\Desktop\毕业论文"
out = r"C:\Users\86153\WeChatProjects\aiXinYiWuTouDi\_thesis_extract"
os.makedirs(out, exist_ok=True)

files = ["开题报告-王麒涵-改1.docx", "文献综述-王麒涵-改1.docx", "大纲.docx"]

for f in files:
    path = os.path.join(src, f)
    print("="*100)
    print("FILE:", f)
    print("="*100)
    # extract images
    media_dir = os.path.join(out, f.replace(".docx","")+"_media")
    os.makedirs(media_dir, exist_ok=True)
    try:
        with zipfile.ZipFile(path) as z:
            for n in z.namelist():
                if n.startswith("word/media/"):
                    data = z.read(n)
                    base = os.path.basename(n)
                    with open(os.path.join(media_dir, base), "wb") as fh:
                        fh.write(data)
                    print("MEDIA:", base, len(data), "bytes")
    except Exception as e:
        print("zip error", e)

    doc = Document(path)
    # paragraphs
    for i, p in enumerate(doc.paragraphs):
        t = p.text.strip()
        if t:
            print(f"[P{i}] {t}")
    # tables
    for ti, tbl in enumerate(doc.tables):
        print(f"--- TABLE {ti} ---")
        for row in tbl.rows:
            cells = [c.text.strip().replace("\n"," / ") for c in row.cells]
            print(" | ".join(cells))
