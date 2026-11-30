import zipfile
files = [r"C:\Users\86153\Desktop\毕业论文\大纲.docx", r"C:\Users\86153\Desktop\毕业论文\开题报告-王麒涵-改1.docx", r"C:\Users\86153\Desktop\毕业论文\文献综述-王麒涵-改1.docx"]
for f in files:
    print("====", f)
    with zipfile.ZipFile(f) as z:
        for n in z.namelist():
            print(n, z.getinfo(n).file_size)
