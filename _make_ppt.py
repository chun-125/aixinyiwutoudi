# -*- coding: utf-8 -*-
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from pptx.oxml.ns import qn

GREEN   = RGBColor(0x1B, 0x5E, 0x20)
GREEN2  = RGBColor(0x2E, 0x7D, 0x32)
GREEN3  = RGBColor(0x66, 0xBB, 0x6A)
GREENBG = RGBColor(0xE8, 0xF5, 0xE9)
BLUE    = RGBColor(0x15, 0x65, 0xC0)
BLUEBG  = RGBColor(0xE3, 0xF2, 0xFD)
AMBERBG = RGBColor(0xFD, 0xF3, 0xE3)
DARK    = RGBColor(0x1F, 0x29, 0x33)
GRAY    = RGBColor(0x55, 0x5F, 0x66)
WHITE   = RGBColor(0xFF, 0xFF, 0xFF)
AMBER   = RGBColor(0xEF, 0x6C, 0x00)
LINEG   = RGBColor(0xD5, 0xE3, 0xD6)
LINEB   = RGBColor(0xC7, 0xDE, 0xF0)

FONT = "微软雅黑"
SW, SH = Inches(13.333), Inches(7.5)

prs = Presentation()
prs.slide_width = SW
prs.slide_height = SH
BLANK = prs.slide_layouts[6]

def _set_font(run, name=FONT, size=18, bold=False, italic=False, color=DARK):
    f = run.font
    f.name = name
    f.size = Pt(size)
    f.bold = bold
    f.italic = italic
    f.color.rgb = color
    rPr = run._r.get_or_add_rPr()
    for tag in ('a:ea','a:cs'):
        el = rPr.find(qn(tag))
        if el is None:
            el = rPr.makeelement(qn(tag), {})
            rPr.append(el)
        el.set('typeface', name)

def add_rect(slide, x, y, w, h, fill, line=None, shape=MSO_SHAPE.RECTANGLE, radius=None):
    sp = slide.shapes.add_shape(shape, x, y, w, h)
    sp.fill.solid()
    sp.fill.fore_color.rgb = fill
    if line is None:
        sp.line.fill.background()
    else:
        sp.line.color.rgb = line
        sp.line.width = Pt(0.75)
    sp.shadow.inherit = False
    if radius is not None and shape == MSO_SHAPE.ROUNDED_RECTANGLE:
        try:
            sp.adjustments[0] = radius
        except Exception:
            pass
    return sp

def add_text(slide, x, y, w, h, runs, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP,
             space_after=4, line_spacing=1.0, wrap=True):
    tb = slide.shapes.add_textbox(x, y, w, h)
    tf = tb.text_frame
    tf.word_wrap = wrap
    tf.vertical_anchor = anchor
    tf.margin_left = 0
    tf.margin_right = 0
    tf.margin_top = 0
    tf.margin_bottom = 0
    first = True
    for para in runs:
        p = tf.paragraphs[0] if first else tf.add_paragraph()
        first = False
        p.alignment = align
        p.space_after = Pt(space_after)
        p.line_spacing = line_spacing
        for (t, size, bold, color) in para:
            r = p.add_run()
            r.text = t
            _set_font(r, size=size, bold=bold, color=color)
    return tb

def slide_header(slide, title, sub=None):
    add_rect(slide, 0, 0, SW, Inches(0.14), GREEN2)
    add_rect(slide, Inches(0.55), Inches(0.45), Inches(0.16), Inches(0.72), GREEN3)
    add_text(slide, Inches(0.92), Inches(0.34), Inches(11.6), Inches(0.95),
             [[(title, 28, True, DARK)]], anchor=MSO_ANCHOR.MIDDLE)
    if sub:
        add_text(slide, Inches(0.94), Inches(1.12), Inches(11.6), Inches(0.4),
                 [[(sub, 13, False, GRAY)]])
    add_text(slide, Inches(0.55), Inches(7.05), Inches(8), Inches(0.35),
             [[("贵州师范大学 · 本科毕业论文（设计）开题答辩", 10, False, GRAY)]])
    return slide

def page_num(slide, n):
    add_text(slide, Inches(12.0), Inches(7.05), Inches(1.1), Inches(0.35),
             [[(str(n), 10, False, GRAY)]], align=PP_ALIGN.RIGHT)

def bullets(slide, x, y, w, h, items, size=16, gap=6, line_spacing=1.08):
    paras = []
    for (t, lvl, bold, color) in items:
        glyph = {0:"■ ", 1:"  · ", 2:"    – "}[lvl]
        paras.append([(glyph + t, size - (2 if lvl else 0), bold, color)])
    return add_text(slide, x, y, w, h, paras, space_after=gap, line_spacing=line_spacing)

# ============================================================ SLIDE 1 封面
s = prs.slides.add_slide(BLANK)
add_rect(s, 0, 0, SW, SH, GREENBG)
add_rect(s, 0, Inches(2.5), Inches(0.22), Inches(2.5), GREEN2)
add_text(s, Inches(0.9), Inches(1.05), Inches(11.5), Inches(0.5),
         [[("贵州师范大学 · 本科毕业论文（设计）开题答辩", 16, False, GREEN2)]])
add_text(s, Inches(0.9), Inches(1.7), Inches(11.5), Inches(1.9),
         [[("基于LBS与众包模式的", 40, True, DARK)],
          [("社区旧衣投递回收服务小程序设计", 40, True, DARK)]],
         line_spacing=1.15)
add_rect(s, Inches(0.9), Inches(3.75), Inches(2.6), Inches(0.035), GREEN3)
info = [("学生姓名", "王麒涵"), ("指导教师", "谢晶　副教授"),
        ("学　　院", "国际教育学院"), ("专　　业", "计算机科学与技术（3+1）"),
        ("答　辩　人", "王麒涵　｜　2023级")]
py = 4.05
for k, v in info:
    add_text(s, Inches(0.9), Inches(py), Inches(2.0), Inches(0.45), [[(k, 15, True, GREEN2)]])
    add_text(s, Inches(2.9), Inches(py), Inches(6.5), Inches(0.45), [[(v, 15, False, DARK)]])
    py += 0.48
add_text(s, Inches(0.9), Inches(6.55), Inches(8), Inches(0.4), [[("答辩时间：2026年9月", 13, False, GRAY)]])

# ============================================================ SLIDE 2 目录
s = prs.slides.add_slide(BLANK)
slide_header(s, "目 录", "CONTENTS")
toc = [("01", "研究背景与意义", "背景 · 意义"),
       ("02", "研究思路与方向", "研究现状 · 思路 · 方法"),
       ("03", "研究内容", "系统功能模块 · 功能结构图"),
       ("04", "创新点", "四项主要创新"),
       ("05", "总结与展望", "总结 · 展望")]
y = 1.85
for num, title, desc in toc:
    add_rect(s, Inches(1.0), Inches(y), Inches(0.85), Inches(0.85), GREEN2, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.25)
    add_text(s, Inches(1.0), Inches(y+0.12), Inches(0.85), Inches(0.6), [[(num, 20, True, WHITE)]], align=PP_ALIGN.CENTER)
    add_text(s, Inches(2.2), Inches(y+0.03), Inches(8.0), Inches(0.5), [[(title, 20, True, DARK)]])
    add_text(s, Inches(2.2), Inches(y+0.52), Inches(8.0), Inches(0.35), [[(desc, 12.5, False, GRAY)]])
    y += 1.0
page_num(s, 2)

# ============================================================ SLIDE 3 研究背景与意义（补充）
s = prs.slides.add_slide(BLANK)
slide_header(s, "研究背景与意义", "Research Background & Significance")
add_rect(s, Inches(0.55), Inches(1.55), Inches(6.05), Inches(5.2), GREENBG, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
add_text(s, Inches(0.9), Inches(1.72), Inches(5.4), Inches(0.45), [[("研究背景", 19, True, GREEN2)]])
bullets(s, Inches(0.9), Inches(2.22), Inches(5.45), Inches(4.4), [
    ("国家战略：生态文明建设与“双碳”战略深入推进", 0, True, DARK),
    ("我国每年废旧纺织品超 2600 万吨，综合利用率不足 15%", 0, True, DARK),
    ("传统回收：线下固定回收箱 + 公益组织定期收集", 0, False, DARK),
    ("痛点：投递点分布不均、信息不透明、不知去哪投递", 1, False, GRAY),
    ("产业链上游“居民投递”是短板：参与度低、跟踪反馈欠缺", 1, False, GRAY),
    ("微信小程序“即用即走”，成为生活服务的重要载体", 0, False, DARK),
], size=13, gap=7, line_spacing=1.05)
add_rect(s, Inches(6.85), Inches(1.55), Inches(6.0), Inches(5.2), AMBERBG, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
add_text(s, Inches(7.2), Inches(1.72), Inches(5.4), Inches(0.45), [[("研究意义", 19, True, AMBER)]])
bullets(s, Inches(7.2), Inches(2.22), Inches(5.4), Inches(4.4), [
    ("理论意义：众包理念 + LBS 应用于公益回收，丰富 UGC 公益研究，推动技术与公益交叉融合", 0, True, DARK),
    ("现实意义：降低投递门槛、提升回收率，助力循环经济与“双碳”目标", 0, True, DARK),
    ("社会价值：提高公众环保参与度，推动绿色低碳生活", 0, False, DARK),
    ("应用价值：众包补充投递点数据，破解信息更新滞后、覆盖不足", 0, False, DARK),
    ("技术价值：探索小程序 + LBS + 云开发 + UGC 审核的公益信息系统设计", 0, False, DARK),
], size=13, gap=7, line_spacing=1.05)
page_num(s, 3)

# ============================================================ SLIDE 4 研究现状与空白（方向）
s = prs.slides.add_slide(BLANK)
slide_header(s, "研究思路与方向 · 研究现状", "Literature Review → Research Gap")
bullets(s, Inches(0.55), Inches(1.6), Inches(12.2), Inches(3.0), [
    ("国外：纺织品循环经济、生产者责任延伸、社区回收网络成果较丰富；LBS 在商业/交通/救援广泛应用", 0, True, DARK),
    ("国内：旧衣回收产业链、校园回收优化、系统实现研究增多；小程序+LBS 定位已有实际验证", 0, True, DARK),
    ("众包与 UGC：内容持续生成机制与质量治理受关注；公益积分激励在社区已有实践", 0, True, DARK),
], size=15, gap=8)
add_text(s, Inches(0.55), Inches(4.15), Inches(12.2), Inches(0.45), [[("现有研究空白（本课题切入点）", 16, True, GREEN2)]])
add_rect(s, Inches(0.55), Inches(4.65), Inches(12.2), Inches(2.15), GREENBG, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.08)
bullets(s, Inches(0.95), Inches(4.85), Inches(11.5), Inches(1.8), [
    ("单一渠道为主，鲜有“线上预约 + 线下自助”双渠道融合的系统研究", 0, False, DARK),
    ("众包理念 + UGC 审核引入旧衣投递点信息共建的研究仍较缺乏", 0, False, DARK),
    ("面向社区、融合 LBS 就近查询与公益激励的小程序平台研究尚不多见", 0, False, DARK),
], size=15, gap=7)
page_num(s, 4)

# ============================================================ SLIDE 5 研究思路与方法
s = prs.slides.add_slide(BLANK)
slide_header(s, "研究思路与方向 · 思路与方法", "Research Approach & Methods")
steps = ["需求分析", "系统设计", "系统实现", "系统测试"]
sx = 0.85
for i, st in enumerate(steps):
    add_rect(s, Inches(sx), Inches(1.85), Inches(2.5), Inches(1.0), GREEN2, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.18)
    add_text(s, Inches(sx), Inches(2.08), Inches(2.5), Inches(0.55), [[(st, 18, True, WHITE)]], align=PP_ALIGN.CENTER)
    if i < len(steps)-1:
        add_text(s, Inches(sx+2.5), Inches(2.05), Inches(0.55), Inches(0.6), [[("→", 20, True, GREEN3)]], align=PP_ALIGN.CENTER)
    sx += 3.05
add_text(s, Inches(0.55), Inches(3.35), Inches(12.2), Inches(0.5), [[("主要研究方法", 17, True, GREEN2)]])
bullets(s, Inches(0.55), Inches(3.9), Inches(12.2), Inches(3.0), [
    ("文献综合研究法：梳理旧衣回收、小程序、LBS、众包与UGC等文献，提供理论依据", 0, True, DARK),
    ("案例分析法：调研现有旧衣回收小程序的功能、模式与不足，指导功能设计", 0, True, DARK),
    ("系统开发法：按软件工程流程完成需求分析、设计、编码与测试（小程序 + 微信云开发）", 0, True, DARK),
], size=15.5, gap=9)
page_num(s, 5)

# ============================================================ SLIDE 6 技术路线
s = prs.slides.add_slide(BLANK)
slide_header(s, "研究思路与方向 · 技术路线", "Technical Route")
bands = [
    ("前端表现层", "WXML · WXSS · JavaScript", GREEN2, WHITE),
    ("云开发服务层", "云数据库 · 云函数 · 云存储", GREEN3, DARK),
    ("能力与角色层", "LBS定位 / 地图组件与API / 地理距离计算 / UGC审核　｜　用户端 · 管理员端", GREENBG, DARK),
]
by = 1.75
for name, detail, fill, tc in bands:
    add_rect(s, Inches(0.85), Inches(by), Inches(11.6), Inches(1.05), fill, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.14)
    add_text(s, Inches(1.25), Inches(by+0.12), Inches(3.0), Inches(0.8), [[(name, 18, True, tc)]], anchor=MSO_ANCHOR.MIDDLE)
    add_text(s, Inches(4.4), Inches(by+0.12), Inches(7.8), Inches(0.8), [[(detail, 15, False, tc)]], anchor=MSO_ANCHOR.MIDDLE)
    if by < 3.85:
        add_text(s, Inches(6.3), Inches(by+1.05), Inches(0.8), Inches(0.45), [[("↓", 16, True, GREEN3)]], align=PP_ALIGN.CENTER)
    by += 1.42
add_text(s, Inches(0.85), Inches(6.15), Inches(11.6), Inches(0.7),
         [[("总体技术路线：微信小程序（前端）+ 微信云开发（后端），用户端与管理端两类角色协同。", 14, False, GRAY)]])
page_num(s, 6)

# ============================================================ SLIDE 7 研究内容·功能模块（卡片化）
s = prs.slides.add_slide(BLANK)
slide_header(s, "研究内容 · 系统功能模块", "System Function Modules")

def user_card(x, y, w, h, name, desc):
    add_rect(s, x, y, w, h, WHITE, line=LINEG, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.10)
    add_rect(s, x, y, Inches(0.08), h, GREEN2)
    add_text(s, x+Inches(0.22), y+Inches(0.09), w-Inches(0.38), Inches(0.34), [[(name, 12.5, True, DARK)]])
    add_text(s, x+Inches(0.22), y+Inches(0.46), w-Inches(0.38), Inches(0.45), [[(desc, 9.5, False, GRAY)]], line_spacing=0.95)

def admin_card(x, y, w, h, num, name, desc):
    add_rect(s, x, y, w, h, WHITE, line=LINEB, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.10)
    add_rect(s, x, y, Inches(0.08), h, BLUE)
    add_rect(s, x+Inches(0.28), y+Inches(0.28), Inches(0.56), Inches(0.56), BLUE, shape=MSO_SHAPE.OVAL)
    add_text(s, x+Inches(0.28), y+Inches(0.36), Inches(0.56), Inches(0.4), [[(num, 16, True, WHITE)]], align=PP_ALIGN.CENTER)
    add_text(s, x+Inches(1.0), y+Inches(0.30), w-Inches(1.25), Inches(0.55), [[(name, 13.5, True, DARK)]], anchor=MSO_ANCHOR.MIDDLE)
    add_text(s, x+Inches(0.3), y+Inches(1.02), w-Inches(0.6), Inches(0.9), [[(desc, 10.5, False, GRAY)]], line_spacing=1.05)

# 左：用户端
add_rect(s, Inches(0.55), Inches(1.55), Inches(6.1), Inches(5.2), GREENBG, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.04)
add_text(s, Inches(0.85), Inches(1.7), Inches(5.6), Inches(0.42), [[("用户端（8 个核心模块）", 17, True, GREEN2)]])
users = [
    ("用户登录与授权", "微信授权登录，安全进入"),
    ("线上预约上门取件", "在线预约，上门回收"),
    ("社区投递点查询（LBS）", "就近查询，实时距离"),
    ("自主上传投递点", "众包共建，审核发布"),
    ("社区交流评论", "评分评论，状态反馈"),
    ("投递/预约记录查询", "记录可查，透明可溯"),
    ("公益积分", "投递积分，激励参与"),
    ("公益商城（积分兑换）", "积分兑换，形成闭环"),
]
gw, gh, gx0, gy0 = 2.75, 0.98, 0.85, 2.28
gdx, gdy = 0.15, 0.12
for i, (nm, ds) in enumerate(users):
    r, c = divmod(i, 2)
    user_card(Inches(gx0 + c*(gw+gdx)), Inches(gy0 + r*(gh+gdy)), Inches(gw), Inches(gh), nm, ds)

# 右：管理员端
add_rect(s, Inches(6.85), Inches(1.55), Inches(6.0), Inches(5.2), BLUEBG, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.04)
add_text(s, Inches(7.15), Inches(1.7), Inches(5.6), Inches(0.42), [[("管理员端（4 个核心模块）", 17, True, BLUE)]])
admins = [
    ("投递点审核", "对用户上传的投递点信息进行真实性审核，保障平台数据质量"),
    ("预约订单处理", "受理线上预约，调度上门取件与订单流转"),
    ("投递点状态管理", "维护投递点开放 / 已满 / 维护中等状态"),
    ("用户与数据管理", "用户管理、数据统计与权限控制"),
]
aw, ah, ax0, ay0 = 2.7, 2.05, 7.15, 2.28
adx, ady = 0.15, 0.15
for i, (nm, ds) in enumerate(admins):
    r, c = divmod(i, 2)
    admin_card(Inches(ax0 + c*(aw+adx)), Inches(ay0 + r*(ah+ady)), Inches(aw), Inches(ah), ["①","②","③","④"][i], nm, ds)

page_num(s, 7)

# ============================================================ SLIDE 8 功能结构图
s = prs.slides.add_slide(BLANK)
slide_header(s, "研究内容 · 系统功能结构图", "System Function Architecture Diagram")
img_path = r"C:\Users\86153\WeChatProjects\aiXinYiWuTouDi\_thesis_extract\功能结构图.png"
iw, ih = 4407, 3184
box_h = Inches(5.15)
box_w = Emu(int(box_h * iw / ih))
if box_w > Inches(12.2):
    box_w = Inches(12.2)
    box_h = Emu(int(box_w * ih / iw))
x = int((SW - box_w) / 2)
y = int(Inches(1.55) + (Inches(5.45) - box_h) / 2)
s.shapes.add_picture(img_path, x, y, width=box_w, height=box_h)
page_num(s, 8)

# ============================================================ SLIDE 9 创新点
s = prs.slides.add_slide(BLANK)
slide_header(s, "创新点", "Innovations")
innov = [
    ("①", "基于众包与 UGC 的社区投递点信息共建机制",
     "用户自主上传投递点（位置/照片/时间/电话），管理员审核后共享，快速扩充与动态更新投递点数据。"),
    ("②", "“线上预约 + 线下自助”双渠道融合的投递服务体系",
     "预约上门 + LBS 就近自助投递，实时展示距离、状态（开放/已满/维护中）与评分。"),
    ("③", "审核机制 + 社区反馈的投递点数据质量保障体系",
     "“上传—审核—反馈—状态动态更新”闭环，多人反馈动态调整投递点显示状态。"),
    ("④", "公益积分激励与投递行为闭环设计",
     "完成投递获取公益积分，可在公益商城兑换，形成“投递—激励”闭环，提升留存。"),
]
y = 1.6
for num, title, desc in innov:
    add_rect(s, Inches(0.55), Inches(y), Inches(12.2), Inches(1.18), GREENBG, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.12)
    add_rect(s, Inches(0.55), Inches(y), Inches(0.85), Inches(1.18), GREEN2, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.12)
    add_text(s, Inches(0.55), Inches(y+0.22), Inches(0.85), Inches(0.7), [[(num, 24, True, WHITE)]], align=PP_ALIGN.CENTER)
    add_text(s, Inches(1.7), Inches(y+0.08), Inches(10.9), Inches(0.42), [[(title, 15.5, True, DARK)]])
    add_text(s, Inches(1.7), Inches(y+0.56), Inches(10.9), Inches(0.55), [[(desc, 11.5, False, GRAY)]], line_spacing=1.0)
    y += 1.33
page_num(s, 9)

# ============================================================ SLIDE 10 总结与展望
s = prs.slides.add_slide(BLANK)
slide_header(s, "总结与展望", "Summary & Outlook")
add_rect(s, Inches(0.55), Inches(1.6), Inches(6.0), Inches(4.9), GREENBG, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.06)
add_text(s, Inches(0.9), Inches(1.78), Inches(5.3), Inches(0.45), [[("研究总结", 18, True, GREEN2)]])
bullets(s, Inches(0.9), Inches(2.3), Inches(5.3), Inches(3.9), [
    ("面向社区旧衣投递“最后一公里”，构建信息服务小程序", 0, True, DARK),
    ("融合线上预约 + 线下自助双渠道", 0, True, DARK),
    ("引入众包 UGC + 审核闭环保障数据质量", 0, True, DARK),
    ("公益积分激励形成投递行为闭环", 0, True, DARK),
], size=14, gap=8)
add_rect(s, Inches(6.85), Inches(1.6), Inches(6.0), Inches(4.9), AMBERBG, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.06)
add_text(s, Inches(7.2), Inches(1.78), Inches(5.3), Inches(0.45), [[("后续展望", 18, True, AMBER)]])
bullets(s, Inches(7.2), Inches(2.3), Inches(5.3), Inches(3.9), [
    ("智能推荐：基于位置与评分的投递点推荐", 0, False, DARK),
    ("数据深化：GIS / 大数据分析回收热度与流向", 0, False, DARK),
    ("生态对接：与再生利用企业、公益组织互联", 0, False, DARK),
    ("多端拓展：跨平台与多场景复用", 0, False, DARK),
], size=14, gap=8)
page_num(s, 10)

# ============================================================ SLIDE 11 致谢
s = prs.slides.add_slide(BLANK)
add_rect(s, 0, 0, SW, SH, GREENBG)
add_rect(s, 0, Inches(3.0), SW, Inches(0.045), GREEN3)
add_text(s, 0, Inches(2.35), SW, Inches(1.2), [[("感谢各位老师的聆听与指导", 40, True, GREEN2)]], align=PP_ALIGN.CENTER)
add_text(s, 0, Inches(3.65), SW, Inches(0.6), [[("恳请各位老师批评指正", 22, False, GRAY)]], align=PP_ALIGN.CENTER)
add_text(s, 0, Inches(5.4), SW, Inches(0.5), [[("汇报人：王麒涵", 14, False, GRAY)]], align=PP_ALIGN.CENTER)

out = r"C:\Users\86153\Desktop\毕业论文\开题答辩PPT-王麒涵-改2.pptx"
prs.save(out)
print("SAVED", out)
print("slides:", len(prs.slides._sldIdLst))

