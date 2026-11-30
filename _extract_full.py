import zipfile, os
from docx import Document

src = r"C:\Users\86153\Desktop\毕业论文"
out = r"C:\Users\86153\WeChatProjects\aiXinYiWuTouDi\_thesis_extract"
os.makedirs(out, exist_ok=True)

# extract image from 大纲
with zipfile.ZipFile(os.path.join(src, "大纲.docx")) as z:
    data = z.read("word/media/image1.png")
img = os.path.join(out, "功能结构图.png")
with open(img, "wb") as fh:
    fh.write(data)
print("saved", img, len(data))

files = ["开题报告-王麒涵-改1.docx", "文献综述-王麒涵-改1.docx", "大纲.docx"]
for f in files:
    path = os.path.join(src, f)
    doc = Document(path)
    txt = []
    txt.append("#"*30 + f + "#"*30)
    for p in doc.paragraphs:
        t = p.text.strip()
        if t:
            txt.append(t)
    for ti, tbl in enumerate(doc.tables):
        txt.append(f"--- TABLE {ti} ---")
        for row in tbl.rows:
            seen = []
            for c in row.cells:
                ct = c.text.strip()
                if not seen or seen[-1] != ct:
                    seen.append(ct)
            txt.append(" | ".join(seen))
    full = "\n".join(txt)
    outtxt = os.path.join(out, f.replace(".docx", "") + ".txt")
    with open(outtxt, "w", encoding="utf-8") as fh:
        fh.write(full)
    print("saved", outtxt, len(full))
