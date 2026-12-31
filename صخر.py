# ==============================================================================
# الملف: main_customs_system.py
# نظام تدقيق وتحليل البيانات الجمركية الآلية المتكامل - النسخة الديناميكية لقاعدة البيانات
# ==============================================================================

from kivy.app import App
from kivy.uix.screenmanager import ScreenManager, Screen, FadeTransition
from kivy.uix.boxlayout import BoxLayout
from kivy.uix.gridlayout import GridLayout
from kivy.uix.scrollview import ScrollView
from kivy.uix.label import Label
from kivy.uix.button import Button
from kivy.uix.popup import Popup
from kivy.uix.dropdown import DropDown
from kivy.uix.textinput import TextInput
from kivy.uix.spinner import Spinner
from kivy.uix.checkbox import CheckBox
from kivy.uix.progressbar import ProgressBar
from kivy.graphics import Color, Rectangle, RoundedRectangle, Line
from kivy.metrics import dp
from kivy.clock import Clock
from kivy.core.text import LabelBase
from kivy.utils import get_color_from_hex
from kivy.core.window import Window
import os
import re
import sqlite3
import pandas as pd
from bidi.algorithm import get_display
import arabic_reshaper
from datetime import datetime
import threading
import logging
import json

# --- مكتبات التصدير ---
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side

# ==================== الإعدادات والثوابت ====================
ARABIC_FONT_PATH = '/storage/emulated/0/Bas/Fonts/Amiri-1.001/Amiri-1.001/Amiri-Regular.ttf'
DEFAULT_EXCEL_DIR = '/storage/emulated/0/Bos 2028/سجل المراجعه/'
DB_FILE_PATH = os.path.join(DEFAULT_EXCEL_DIR, 'dynamic_report.db')

if not os.path.exists(DEFAULT_EXCEL_DIR):
    try:
        os.makedirs(DEFAULT_EXCEL_DIR, exist_ok=True)
    except:
        pass

FONT_NAME_TO_USE = 'Roboto'
if os.path.exists(ARABIC_FONT_PATH):
    LabelBase.register(name='ArabicFont', fn_regular=ARABIC_FONT_PATH)
    FONT_NAME_TO_USE = 'ArabicFont'

PRIMARY_COLOR = get_color_from_hex('#1E293B')
ACCENT_COLOR = get_color_from_hex('#2563EB')
DETAIL_BTN_COLOR = get_color_from_hex('#0D9488')
DANGER_COLOR = get_color_from_hex('#DC2626')
SUCCESS_COLOR = get_color_from_hex('#16A34A')
HEADER_BG = get_color_from_hex('#1E293B')

NORMAL_ROW_COLOR1 = [1.0, 1.0, 1.0, 1.0]
GRID_LINE_COLOR = get_color_from_hex('#CBD5E1')
WARNING_COLOR = get_color_from_hex('#D97706')
CARD_BORDER_COLOR = get_color_from_hex('#E2E8F0')
CARD_BG_COLOR = get_color_from_hex('#FFFFFF')
APP_BG_COLOR = get_color_from_hex('#F8FAFC')
ACTIVE_TEXT_COLOR = get_color_from_hex('#FDE047')
POPUP_BORDER_COLOR = get_color_from_hex('#38BDF8')

LOG_PATH = os.path.join(DEFAULT_EXCEL_DIR, 'app.log')
logging.basicConfig(filename=LOG_PATH, level=logging.ERROR, format='%(asctime)s - %(levelname)s - %(message)s')

TEXT_CACHE = {}

FALLBACK_GROUP_COLUMNS = {
    'المجموعة الأولى': [
        'البند التعريفي', 'الفئة', 'المنشأ', 'القيمة CIF', 'القيمة بالاجنبي', 
        'الوزن القائم', 'الوزن الصافي', 'اسم المستورد', 'رقم البيان'
    ],
    'المجموعة الثانية': [
        'البند التعريفي', 'الفئة الرسوم', 'اسم السلعة', 'القيمة الجمركية', 
        'اسم المستورد', 'رقم البيان', 'رمز المنفذ', 'المنفذ'
    ]
}

INTERNAL_SYSTEM_COLUMNS = {'id', 'تاريخ_الترحيل_النظام'}

def log_error(error_message):
    try:
        logging.error(str(error_message))
    except:
        pass

def clean_col_name(c):
    if not c: return ""
    return re.sub(r'[\s\.\_\-\(\)]+', '', str(c)).strip()

def reshape_text_func(text):
    if text is None or str(text) == "nan" or str(text).strip() == "":
        return ""
    text_str = str(text).strip()
    if text_str in TEXT_CACHE:
        return TEXT_CACHE[text_str]
    try:
        has_arabic = any('\u0600' <= char <= '\u06FF' for char in text_str)
        if has_arabic:
            reshaped = arabic_reshaper.reshape(text_str)
            result = get_display(reshaped)
        else:
            result = text_str
        TEXT_CACHE[text_str] = result
        return result
    except:
        return text_str

def get_group_schema_columns(group_name):
    prefix = "".join(c if c.isalnum() else "_" for c in group_name)
    columns = []
    
    if os.path.exists(DB_FILE_PATH):
        try:
            conn = sqlite3.connect(DB_FILE_PATH)
            cursor = conn.cursor()
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != 'system_groups' AND name != 'custom_reports_registry';")
            matching_tables = [t[0] for t in cursor.fetchall() if t[0].startswith(prefix + "__") or t[0] == prefix]
            
            if matching_tables:
                first_table = matching_tables[0]
                cursor.execute(f"PRAGMA table_info([{first_table}]);")
                columns_info = cursor.fetchall()
                for col in columns_info:
                    col_name = col[1]
                    if col_name not in INTERNAL_SYSTEM_COLUMNS:
                        columns.append(col_name)
            conn.close()
        except Exception as e:
            log_error(f"Error fetching schema dynamically for {group_name}: {e}")

    if not columns:
        return FALLBACK_GROUP_COLUMNS.get(group_name, FALLBACK_GROUP_COLUMNS['المجموعة الثانية'])

    return columns


# ==================== مكونات الهوية البصرية (3D Cards & Floating Popup) ====================
class GridCardButton(ButtonBehavior, BoxLayout):
    """بطاقة/زر ثلاثي الأبعاد بأربع طبقات في Canvas وحركة نزول dp(1.5) عند الضغط."""
    def __init__(self, bg_color=None, radius_val=dp(11), **kwargs):
        super().__init__(**kwargs)
        self.card_bg_color = bg_color if bg_color is not None else ACCENT_COLOR
        self.radius_val = radius_val
        self._press_offset = 0
        self.bind(pos=self._update_canvas, size=self._update_canvas, state=self._on_state_change)

    def _on_state_change(self, instance, value):
        self._press_offset = dp(1.5) if value == "down" else 0
        self._update_canvas()

    def _update_canvas(self, *args):
        self.canvas.before.clear()
        x, y = self.pos
        w, h = self.size
        r = self.radius_val
        off = self._press_offset
        depth = dp(4)
        c = self.card_bg_color
        extrusion_color = (c[0] * 0.55, c[1] * 0.55, c[2] * 0.55, c[3] if len(c) > 3 else 1.0)
        with self.canvas.before:
            # 1. ظل ساقط ناعم
            Color(0, 0, 0, 0.16)
            RoundedRectangle(pos=(x, y - dp(2)), size=(w, h - dp(1)), radius=[r])
            # 2. طبقة السمك السفلية داكنة بنسبة 55% (Extrusion)
            Color(*extrusion_color)
            RoundedRectangle(pos=(x, y), size=(w, h - dp(2)), radius=[r])
            # 3. الواجهة العلوية بزوايا دائرية dp(11)
            Color(*c)
            RoundedRectangle(pos=(x, y + depth - off), size=(w, h - depth), radius=[r])
            # 4. خط إضاءة علوي رفيع (Top Light Bevel)
            Color(1, 1, 1, 0.25)
            Line(rounded_rectangle=(x + dp(1.5), y + depth - off + dp(1), w - dp(3), h - depth - dp(2), r), width=dp(1.1))


class FloatingActionPopup(Popup):
    """نافذة عائمة بإطار سماوي #38BDF8 وظل مزدوج وعنوان #FDE047."""
    def __init__(self, title="", **kwargs):
        kwargs.setdefault("title_color", ACTIVE_TEXT_COLOR)
        kwargs.setdefault("title_font", FONT_NAME_TO_USE)
        kwargs.setdefault("title_size", "15sp")
        kwargs.setdefault("separator_color", POPUP_BORDER_COLOR)
        kwargs.setdefault("background", "")
        kwargs.setdefault("background_color", (0, 0, 0, 0))
        super().__init__(title=title, **kwargs)
        self.bind(pos=self._draw_popup_chrome, size=self._draw_popup_chrome)

    def _draw_popup_chrome(self, *args):
        self.canvas.before.clear()
        x, y = self.pos
        w, h = self.size
        r = dp(12)
        with self.canvas.before:
            # ظل خارجي مزدوج
            Color(0, 0, 0, 0.22)
            RoundedRectangle(pos=(x + dp(2), y - dp(5)), size=(w, h), radius=[r])
            Color(0, 0, 0, 0.35)
            RoundedRectangle(pos=(x + dp(1), y - dp(2)), size=(w, h), radius=[r])
            # خلفية النافذة الأساسية
            Color(*PRIMARY_COLOR)
            RoundedRectangle(pos=(x, y), size=(w, h), radius=[r])
            # إطار سماوي #38BDF8
            Color(*POPUP_BORDER_COLOR)
            Line(rounded_rectangle=(x, y, w, h, r), width=dp(1.8))


class CustomGridCell(Label):
    def __init__(self, bg_color=[1, 1, 1, 1], has_top=True, has_bottom=True, has_left=True, has_right=True, line_color=GRID_LINE_COLOR, **kwargs):
        super().__init__(**kwargs)
        self.font_name = FONT_NAME_TO_USE
        self.bg_color = bg_color
        self.has_top = has_top
        self.has_bottom = has_bottom
        self.has_left = has_left
        self.has_right = has_right
        self.line_color = line_color

        with self.canvas.before:
            self.c_bg = Color(*self.bg_color)
            self.rect_bg = Rectangle(pos=self.pos, size=self.size)
            self.c_line = Color(*self.line_color)
            self.l_top = Line(points=[self.x, self.top, self.right, self.top], width=1)
            self.l_bottom = Line(points=[self.x, self.y, self.right, self.y], width=1)
            self.l_left = Line(points=[self.x, self.y, self.x, self.top], width=1)
            self.l_right = Line(points=[self.right, self.y, self.right, self.top], width=1)
        self.bind(pos=self.update_graphics, size=self.update_graphics)

    def update_graphics(self, *args):
        self.rect_bg.pos = self.pos
        self.rect_bg.size = self.size
        self.l_top.points = [self.x, self.top, self.right, self.top] if self.has_top else [0, 0, 0, 0]
        self.l_bottom.points = [self.x, self.y, self.right, self.y] if self.has_bottom else [0, 0, 0, 0]
        self.l_left.points = [self.x, self.y, self.x, self.top] if self.has_left else [0, 0, 0, 0]
        self.l_right.points = [self.right, self.y, self.right, self.top] if self.has_right else [0, 0, 0, 0]
        self.text_size = (max(0, self.width - dp(6)), None)

class ContextMenuTextInput(TextInput):
    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.font_name = FONT_NAME_TO_USE
    
    def on_touch_down(self, touch):
        if self.collide_point(*touch.pos):
            if touch.button == 'right' or (hasattr(touch, 'is_double_tap') and touch.is_double_tap):
                self.show_context_menu(touch.pos)
                return True
        return super().on_touch_down(touch)

    def show_context_menu(self, pos):
        content = BoxLayout(orientation='vertical', padding=dp(5), spacing=dp(5))
        pop = Popup(title='', content=content, size_hint=(None, None), size=(dp(180), dp(220)), background_color=[0.15, 0.15, 0.15, 0.95], background='')
        
        def do_action(action_type):
            if action_type == 'copy': self.copy()
            elif action_type == 'paste': self.paste()
            elif action_type == 'cut': self.cut()
            elif action_type == 'select_all': self.select_all()
            elif action_type == 'delete': self.text = ""
            pop.dismiss()
            
        actions = [
            ("نسخ", 'copy'),
            ("لصق", 'paste'),
            ("قص", 'cut'),
            ("تحديد الكل", 'select_all'),
            ("حذف", 'delete')
        ]
        for lbl_txt, act in actions:
            btn = Button(text=reshape_text_func(lbl_txt), font_name=FONT_NAME_TO_USE, size_hint_y=None, height=dp(32), background_normal='', background_color=PRIMARY_COLOR, color=[1,1,1,1])
            btn.bind(on_release=lambda x, a=act: do_action(a))
            content.add_widget(btn)
        pop.open()

# ==================== وحدة إدارة تكوين وتخصيص الأعمدة ====================
class ColumnConfigManager:
    SETTINGS_FILE = os.path.join(DEFAULT_EXCEL_DIR, 'screen_columns_settings.json')

    @classmethod
    def load_settings(cls):
        defaults = {
            'المجموعة الأولى': {
                'grouping': ['البند التعريفي', 'الفئة', 'المنشأ'],
                'details': ['اسم المستورد', 'رقم البيان', 'البند التعريفي', 'الفئة', 'المنشأ', 'القيمة CIF']
            },
            'المجموعة الثانية': {
                'grouping': ['البند التعريفي', 'الفئة الرسوم'],
                'details': ['اسم المستورد', 'رقم البيان', 'البند التعريفي', 'الفئة الرسوم', 'اسم السلعة', 'القيمة الجمركية']
            }
        }
        if os.path.exists(cls.SETTINGS_FILE):
            try:
                with open(cls.SETTINGS_FILE, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                    for grp, vals in data.items():
                        if grp in defaults:
                            defaults[grp].update(vals)
                        else:
                            defaults[grp] = vals
            except Exception as e:
                log_error(e)
        return defaults

    @classmethod
    def save_settings(cls, settings_dict):
        try:
            with open(cls.SETTINGS_FILE, 'w', encoding='utf-8') as f:
                json.dump(settings_dict, f, ensure_ascii=False, indent=2)
        except Exception as e:
            log_error(e)

# ==============================================================================
# الشاشة الأولى: شاشة الترحيل (MigrationScreen)
# ==============================================================================
class MigrationScreen(Screen):
    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.build_ui()

    def build_ui(self):
        root_scroll = ScrollView(do_scroll_x=False, bar_width=dp(4))
        self.home_screen = BoxLayout(orientation='vertical', spacing=dp(15), padding=dp(16), size_hint_y=None)
        self.home_screen.bind(minimum_height=self.home_screen.setter('height'))

        with self.home_screen.canvas.before:
            Color(0.96, 0.97, 0.99, 1)
            self.home_rect = Rectangle(pos=self.home_screen.pos, size=self.home_screen.size)
        self.home_screen.bind(pos=lambda s, v: setattr(self.home_rect, 'pos', s.pos), size=lambda s, v: setattr(self.home_rect, 'size', s.size))

        header_card = BoxLayout(orientation='vertical', spacing=dp(5), padding=dp(15), size_hint_y=None, height=dp(85))
        with header_card.canvas.before:
            Color(*PRIMARY_COLOR)
            self.header_bg_rect = RoundedRectangle(pos=header_card.pos, size=header_card.size, radius=[dp(12)])
        header_card.bind(pos=lambda s, v: setattr(self.header_bg_rect, 'pos', s.pos), size=lambda s, v: setattr(self.header_bg_rect, 'size', s.size))

        title_lbl = Label(text=reshape_text_func("سجل المراجعه - ترحيل وفهرسة البيانات الجمركية"), font_name=FONT_NAME_TO_USE, font_size='16sp', bold=True, color=[1, 1, 1, 1], halign='center', valign='middle')
        title_lbl.bind(size=lambda s, w: s.setter('text_size')(s, w))
        header_card.add_widget(title_lbl)

        sub_title_lbl = Label(text=reshape_text_func("استيراد الملفات، المطابقة، وإنشاء الجداول المرجعية الآلية"), font_name=FONT_NAME_TO_USE, font_size='12sp', color=[0.75, 0.85, 0.95, 1], halign='center', valign='middle')
        sub_title_lbl.bind(size=lambda s, w: s.setter('text_size')(s, w))
        header_card.add_widget(sub_title_lbl)
        self.home_screen.add_widget(header_card)

        stats_card_container = BoxLayout(orientation='vertical', spacing=dp(5), padding=dp(10), size_hint_y=None, height=dp(170))
        with stats_card_container.canvas.before:
            Color(1, 1, 1, 1)
            self.stats_bg = RoundedRectangle(pos=stats_card_container.pos, size=stats_card_container.size, radius=[dp(8)])
        stats_card_container.bind(pos=lambda s, v: setattr(self.stats_bg, 'pos', s.pos), size=lambda s, v: setattr(self.stats_bg, 'size', s.size))

        stats_title = Label(text=reshape_text_func("ملخص المجموعات وعدد السجلات الجاهزة للتحليل"), font_name=FONT_NAME_TO_USE, font_size='13sp', bold=True, color=[0.15, 0.23, 0.32, 1], size_hint_y=None, height=dp(25))
        stats_card_container.add_widget(stats_title)

        stats_header_box = BoxLayout(size_hint_y=None, height=dp(32), spacing=dp(2))
        with stats_header_box.canvas.before:
            Color(*HEADER_BG)
            self.sh_rect = Rectangle(pos=stats_header_box.pos, size=stats_header_box.size)
        stats_header_box.bind(pos=lambda s, v: setattr(self.sh_rect, 'pos', s.pos), size=lambda s, v: setattr(self.sh_rect, 'size', s.size))

        h_col1 = Label(text=reshape_text_func("اسم المجموعة"), font_name=FONT_NAME_TO_USE, font_size='11sp', bold=True, color=[1,1,1,1], size_hint_x=0.6, halign='center', valign='middle')
        h_col1.bind(size=lambda s, w: s.setter('text_size')(s, w))
        h_col2 = Label(text=reshape_text_func("عدد السجلات"), font_name=FONT_NAME_TO_USE, font_size='11sp', bold=True, color=[1,1,1,1], size_hint_x=0.4, halign='center', valign='middle')
        h_col2.bind(size=lambda s, w: s.setter('text_size')(s, w))
        stats_header_box.add_widget(h_col1)
        stats_header_box.add_widget(h_col2)
        stats_card_container.add_widget(stats_header_box)

        stats_scroll = ScrollView(do_scroll_x=False, size_hint=(1, 1))
        self.stats_rows_layout = BoxLayout(orientation='vertical', spacing=dp(2), size_hint_y=None)
        self.stats_rows_layout.bind(minimum_height=self.stats_rows_layout.setter('height'))
        stats_scroll.add_widget(self.stats_rows_layout)
        stats_card_container.add_widget(stats_scroll)
        self.home_screen.add_widget(stats_card_container)

        nav_buttons_layout = BoxLayout(orientation='vertical', spacing=dp(10), size_hint_y=None, height=dp(130))
        btn_choose_excel = Button(text=reshape_text_func("اختيار ملف وترحيله للقاعدة"), font_name=FONT_NAME_TO_USE, font_size='14sp', bold=True, size_hint_y=None, height=dp(46), background_normal='', background_color=DETAIL_BTN_COLOR, color=[1, 1, 1, 1])
        btn_choose_excel.bind(on_release=self.open_group_selection_for_migration)
        nav_buttons_layout.add_widget(btn_choose_excel)

        btn_go_to_analytics = Button(text=reshape_text_func("الانتقال لشاشة التحليل والتجميع"), font_name=FONT_NAME_TO_USE, font_size='14sp', bold=True, size_hint_y=None, height=dp(46), background_normal='', background_color=ACCENT_COLOR, color=[1, 1, 1, 1])
        btn_go_to_analytics.bind(on_release=lambda x: App.get_running_app().switch_to_screen("analytics"))
        nav_buttons_layout.add_widget(btn_go_to_analytics)
        self.home_screen.add_widget(nav_buttons_layout)

        self.home_count_label = Label(text=reshape_text_func("جاهز للترحيل والمعالجة..."), font_name=FONT_NAME_TO_USE, color=[0.25, 0.35, 0.48, 1], size_hint_y=None, height=dp(30), font_size='11sp', bold=True, halign='center', valign='middle')
        self.home_count_label.bind(size=lambda s, w: s.setter('text_size')(s, w))
        self.home_screen.add_widget(self.home_count_label)

        root_scroll.add_widget(self.home_screen)
        self.add_widget(root_scroll)

    def on_enter(self):
        self.refresh_groups_stats_table()

    def refresh_groups_stats_table(self):
        if not hasattr(self, 'stats_rows_layout'):
            return
        self.stats_rows_layout.clear_widgets()
        try:
            conn = sqlite3.connect(DB_FILE_PATH)
            cursor = conn.cursor()
            cursor.execute("SELECT group_name FROM system_groups;")
            groups = cursor.fetchall()
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != 'system_groups' AND name != 'custom_reports_registry';")
            all_tables = [t[0] for t in cursor.fetchall()]
            
            for grp in groups:
                g_name = grp[0]
                prefix = "".join(c if c.isalnum() else "_" for c in g_name)
                matching_tables = [t for t in all_tables if t.startswith(prefix + "__") or t == prefix]
                group_record_count = 0
                for tbl in matching_tables:
                    try:
                        cursor.execute(f"SELECT COUNT(*) FROM [{tbl}];")
                        cnt = cursor.fetchone()[0]
                        if cnt: group_record_count += cnt
                    except: pass
                
                row_box = BoxLayout(size_hint_y=None, height=dp(34), spacing=dp(2))
                lbl_name = Label(text=reshape_text_func(f"{g_name}"), font_name=FONT_NAME_TO_USE, font_size='11sp', color=[0.2, 0.25, 0.3, 1], size_hint_x=0.6, halign='right', valign='middle')
                lbl_name.bind(size=lambda s, w: s.setter('text_size')(s, (w[0]-dp(10), w[1])))
                lbl_count = Label(text=reshape_text_func(str(group_record_count)), font_name=FONT_NAME_TO_USE, font_size='11sp', bold=True, color=[0.05, 0.5, 0.45, 1], size_hint_x=0.4, halign='center', valign='middle')
                lbl_count.bind(size=lambda s, w: s.setter('text_size')(s, w))
                row_box.add_widget(lbl_name)
                row_box.add_widget(lbl_count)
                self.stats_rows_layout.add_widget(row_box)
            conn.close()
        except Exception as e:
            log_error(e)

    def open_group_selection_for_migration(self, instance):
        content = BoxLayout(orientation='vertical', padding=dp(10), spacing=dp(10))
        content.add_widget(Label(text=reshape_text_func("اختر المجموعة التي سترحل إليها البيانات"), font_name=FONT_NAME_TO_USE, bold=True, size_hint_y=None, height=dp(40), color=[1, 1, 1, 1]))
        sc = ScrollView(do_scroll_x=False)
        list_layout = BoxLayout(orientation='vertical', spacing=dp(8), size_hint_y=None)
        list_layout.bind(minimum_height=list_layout.setter('height'))
        pop = Popup(title='', content=content, size_hint=(0.9, 0.7), background_color=[0.1, 0.1, 0.1, 0.95], background='')

        try:
            conn = sqlite3.connect(DB_FILE_PATH)
            cursor = conn.cursor()
            cursor.execute("SELECT group_name, is_locked FROM system_groups;")
            groups = cursor.fetchall()
            conn.close()
            for g_name, is_locked in groups:
                if is_locked == 1: continue
                btn_g = Button(text=reshape_text_func(f"ترحيل إلى: {g_name}"), font_name=FONT_NAME_TO_USE, size_hint_y=None, height=dp(45), background_normal='', background_color=PRIMARY_COLOR, color=[1, 1, 1, 1])
                btn_g.bind(on_release=lambda btn, g=g_name: [pop.dismiss(), self.open_internal_file_chooser_for_group(g)])
                list_layout.add_widget(btn_g)
        except Exception as e:
            log_error(e)

        sc.add_widget(list_layout)
        content.add_widget(sc)
        btn_close = Button(text=reshape_text_func("إغلاق"), font_name=FONT_NAME_TO_USE, size_hint_y=None, height=dp(40), background_color=DANGER_COLOR, background_normal='')
        btn_close.bind(on_release=pop.dismiss)
        content.add_widget(btn_close)
        pop.open()

    def open_internal_file_chooser_for_group(self, group_name):
        content = BoxLayout(orientation='vertical', padding=dp(10), spacing=dp(10))
        content.add_widget(Label(text=reshape_text_func(f"اختر ملف Excel أو CSV للترحيل إلى [{group_name}]"), font_name=FONT_NAME_TO_USE, bold=True, size_hint_y=None, height=dp(40), color=[1, 1, 1, 1]))
        sc = ScrollView(do_scroll_x=False)
        list_layout = BoxLayout(orientation='vertical', spacing=dp(8), size_hint_y=None)
        list_layout.bind(minimum_height=list_layout.setter('height'))
        pop = Popup(title='', content=content, size_hint=(0.9, 0.75), background_color=[0.1, 0.1, 0.1, 0.95], background='')

        if os.path.exists(DEFAULT_EXCEL_DIR):
            files = [f for f in os.listdir(DEFAULT_EXCEL_DIR) if f.endswith(('.csv', '.xlsx', '.xls'))]
            if files:
                for f in files:
                    btn_file = Button(text=reshape_text_func(f), font_name=FONT_NAME_TO_USE, size_hint_y=None, height=dp(45), background_normal='', background_color=DETAIL_BTN_COLOR, color=[1, 1, 1, 1])
                    btn_file.bind(on_release=lambda btn, fn=f, gn=group_name: [pop.dismiss(), self.process_and_migrate_file(os.path.join(DEFAULT_EXCEL_DIR, fn), gn)])
                    list_layout.add_widget(btn_file)
            else:
                list_layout.add_widget(Label(text=reshape_text_func("لا توجد ملفات في سجل المراجعه!"), font_name=FONT_NAME_TO_USE, color=[1,0.8,0.8,1]))
        else:
            list_layout.add_widget(Label(text=reshape_text_func("المجلد غير موجود!"), font_name=FONT_NAME_TO_USE, color=[1,0.8,0.8,1]))

        sc.add_widget(list_layout)
        content.add_widget(sc)
        btn_close = Button(text=reshape_text_func("إغلاق"), font_name=FONT_NAME_TO_USE, size_hint_y=None, height=dp(40), background_color=DANGER_COLOR, background_normal='')
        btn_close.bind(on_release=pop.dismiss)
        content.add_widget(btn_close)
        pop.open()

    def process_and_migrate_file(self, file_path, group_name):
        app = App.get_running_app()
        app.show_loading_popup("جاري فحص وتطابق الأعمدة وترحيل البيانات...")
        
        def background_migration():
            try:
                if file_path.endswith('.csv'):
                    try:
                        df = pd.read_csv(file_path, encoding='utf-8-sig', low_memory=False)
                    except:
                        try:
                            df = pd.read_csv(file_path, encoding='latin1', low_memory=False)
                        except:
                            df = pd.read_csv(file_path, encoding='cp1256', low_memory=False)
                else:
                    try:
                        df = pd.read_excel(file_path, sheet_name='Data')
                    except:
                        df = pd.read_excel(file_path, sheet_name=0)

                df.columns = [str(c).strip() for c in df.columns]
                existing_cols = get_group_schema_columns(group_name)
                
                if existing_cols and len(existing_cols) == len(df.columns):
                    df.columns = existing_cols

                Clock.schedule_once(lambda dt: app.update_loading_progress(40, "تطبيق الهيكلية وتوليد المعرفات..."))
                
                file_name_only = os.path.basename(file_path)
                table_prefix = "".join(c if c.isalnum() else "_" for c in group_name)
                file_tbl_name = "".join(c if c.isalnum() else "_" for os_name in [os.path.splitext(file_name_only)[0]] for c in os_name)
                tbl_name = f"{table_prefix}__{file_tbl_name}"

                conn = sqlite3.connect(DB_FILE_PATH)
                cursor = conn.cursor()
                cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != 'system_groups' AND name != 'custom_reports_registry';")
                matching_tables = [t[0] for t in cursor.fetchall() if t[0].startswith(table_prefix + "__") or t[0] == table_prefix]

                max_existing_id = 0
                for tbl in matching_tables:
                    try:
                        df_check = pd.read_sql(f"SELECT [id] FROM [{tbl}]", conn)
                        if not df_check.empty and 'id' in df_check.columns:
                            numeric_ids = df_check['id'].astype(str).str.extract(r'(\d+)')[0].dropna().astype(int)
                            if not numeric_ids.empty:
                                current_max = numeric_ids.max()
                                if current_max > max_existing_id: max_existing_id = current_max
                    except: pass

                df['id'] = [f"ID_{max_existing_id + i + 1}" for i in range(len(df))]
                df['تاريخ_الترحيل_النظام'] = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

                Clock.schedule_once(lambda dt: app.update_loading_progress(75, "حفظ البيانات في القاعدة المركزية..."))
                cursor.execute(f"SELECT name FROM sqlite_master WHERE type='table' AND name='{tbl_name}';")
                if not cursor.fetchone():
                    df.head(0).to_sql(tbl_name, conn, index=False, if_exists='replace')
                df.to_sql(tbl_name, conn, index=False, if_exists='append')
                conn.close()

                Clock.schedule_once(lambda dt: app.update_loading_progress(100, "تم ترحيل البيانات بنجاح!"))
                Clock.schedule_once(lambda dt: app.show_success_toast("تم الترحيل والحفظ بنجاح!"))
                Clock.schedule_once(lambda dt: self.refresh_groups_stats_table())
            except Exception as e:
                log_error(e)
                Clock.schedule_once(lambda dt: app.show_success_toast("حدث خطأ أثناء قراءة أو ترحيل الملف!"))
            finally:
                Clock.schedule_once(lambda dt: app.dismiss_loading_popup(), 0.5)

        threading.Thread(target=background_migration, daemon=True).start()

# ==============================================================================
# الشاشة الثانية: شاشة الإعدادات (SettingsScreen)
# ==============================================================================
class SettingsScreen(Screen):
    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.selected_group_for_config = 'المجموعة الثانية'
        self.build_ui()

    def build_ui(self):
        root = BoxLayout(orientation='vertical', spacing=dp(12), padding=dp(15))
        with root.canvas.before:
            Color(0.96, 0.97, 0.99, 1)
            self.bg_rect = Rectangle(pos=root.pos, size=root.size)
        root.bind(pos=lambda s, v: setattr(self.bg_rect, 'pos', s.pos), size=lambda s, v: setattr(self.bg_rect, 'size', s.size))

        header = BoxLayout(orientation='vertical', size_hint_y=None, height=dp(70), padding=dp(10))
        with header.canvas.before:
            Color(*PRIMARY_COLOR)
            self.h_rect = RoundedRectangle(pos=header.pos, size=header.size, radius=[dp(8)])
        header.bind(pos=lambda s, v: setattr(self.h_rect, 'pos', s.pos), size=lambda s, v: setattr(self.h_rect, 'size', s.size))
        header.add_widget(Label(text=reshape_text_func("شاشة الإعدادات وتخصيص الأعمدة والصلاحيات"), font_name=FONT_NAME_TO_USE, font_size='16sp', bold=True))
        root.add_widget(header)

        btn_box = BoxLayout(orientation='vertical', spacing=dp(12), size_hint_y=None, height=dp(210))

        btn_screen_settings = Button(text=reshape_text_func("إعدادات الشاشة (تخصيص وتوليد التقارير المجمعة)"), font_name=FONT_NAME_TO_USE, font_size='14sp', bold=True, size_hint_y=None, height=dp(48), background_normal='', background_color=DETAIL_BTN_COLOR)
        btn_screen_settings.bind(on_release=self.open_screen_settings_dialog)
        btn_box.add_widget(btn_screen_settings)

        btn_manage = Button(text=reshape_text_func("إدارة وصلاحيات المجموعات (قفل/فتح)"), font_name=FONT_NAME_TO_USE, font_size='14sp', bold=True, size_hint_y=None, height=dp(48), background_normal='', background_color=get_color_from_hex('#D97706'))
        btn_manage.bind(on_release=self.open_groups_management_popup)
        btn_box.add_widget(btn_manage)

        btn_cleanup = Button(text=reshape_text_func("استعراض أو حذف الجداول والتقارير"), font_name=FONT_NAME_TO_USE, font_size='14sp', bold=True, size_hint_y=None, height=dp(48), background_normal='', background_color=DANGER_COLOR)
        btn_cleanup.bind(on_release=self.open_delete_tables_popup)
        btn_box.add_widget(btn_cleanup)

        root.add_widget(btn_box)
        root.add_widget(Label())
        self.add_widget(root)

    def open_screen_settings_dialog(self, inst):
        content = BoxLayout(orientation='vertical', padding=dp(15), spacing=dp(12))
        content.add_widget(Label(text=reshape_text_func("نافذة إعدادات الشاشة وتخصيص التجميع"), font_name=FONT_NAME_TO_USE, bold=True, size_hint_y=None, height=dp(35), color=[1, 1, 1, 1]))

        grp_bar = BoxLayout(size_hint_y=None, height=dp(45), spacing=dp(8))
        grp_bar.add_widget(Label(text=reshape_text_func("المجموعة المحددة:"), font_name=FONT_NAME_TO_USE, size_hint_x=0.35, color=[1, 0.9, 0.4, 1], bold=True))
        
        self.btn_current_group_choice = Button(text=reshape_text_func(f"{self.selected_group_for_config}"), font_name=FONT_NAME_TO_USE, size_hint_x=0.65, background_normal='', background_color=PRIMARY_COLOR)
        self.btn_current_group_choice.bind(on_release=self.open_group_picker_popup)
        grp_bar.add_widget(self.btn_current_group_choice)
        content.add_widget(grp_bar)

        settings_box = BoxLayout(orientation='vertical', spacing=dp(10), padding=dp(10))
        with settings_box.canvas.before:
            Color(0.12, 0.16, 0.22, 1)
            self.sb_rect = RoundedRectangle(pos=settings_box.pos, size=settings_box.size, radius=[dp(8)])
        settings_box.bind(pos=lambda s, v: setattr(self.sb_rect, 'pos', s.pos), size=lambda s, v: setattr(self.sb_rect, 'size', s.size))

        row1 = BoxLayout(size_hint_y=None, height=dp(45), spacing=dp(10))
        row1.add_widget(Label(text=reshape_text_func("الصف 1: أعمدة التجميع:"), font_name=FONT_NAME_TO_USE, size_hint_x=0.45, color=[1,1,1,1]))
        btn_edit_grouping_cols = Button(text=reshape_text_func("أعمدة التجميع..."), font_name=FONT_NAME_TO_USE, size_hint_x=0.55, background_normal='', background_color=DETAIL_BTN_COLOR)
        btn_edit_grouping_cols.bind(on_release=lambda x: self.open_column_selection_subpopup('grouping'))
        row1.add_widget(btn_edit_grouping_cols)
        settings_box.add_widget(row1)

        row2 = BoxLayout(size_hint_y=None, height=dp(45), spacing=dp(10))
        row2.add_widget(Label(text=reshape_text_func("الصف 2: أعمدة التفاصيل:"), font_name=FONT_NAME_TO_USE, size_hint_x=0.45, color=[1,1,1,1]))
        btn_edit_detail_cols = Button(text=reshape_text_func("أعمدة التفاصيل..."), font_name=FONT_NAME_TO_USE, size_hint_x=0.55, background_normal='', background_color=ACCENT_COLOR)
        btn_edit_detail_cols.bind(on_release=lambda x: self.open_column_selection_subpopup('details'))
        row2.add_widget(btn_edit_detail_cols)
        settings_box.add_widget(row2)

        content.add_widget(settings_box)

        pop = Popup(title='', content=content, size_hint=(0.92, 0.65), background_color=[0.1, 0.1, 0.1, 0.95], background='')
        
        btn_close = Button(text=reshape_text_func("حفظ وإغلاق"), font_name=FONT_NAME_TO_USE, size_hint_y=None, height=dp(42), background_color=DETAIL_BTN_COLOR, background_normal='', bold=True)
        btn_close.bind(on_release=lambda b: [pop.dismiss(), self.open_save_report_dialog()])
        content.add_widget(btn_close)
        pop.open()

    def open_save_report_dialog(self):
        content = BoxLayout(orientation='vertical', padding=dp(14), spacing=dp(10))
        content.add_widget(Label(
            text=reshape_text_func("عنوان التقرير / اسم الملف"), 
            font_name=FONT_NAME_TO_USE, bold=True, size_hint_y=None, height=dp(30), color=[1, 0.9, 0.4, 1]
        ))
        content.add_widget(Label(
            text=reshape_text_func("سيتم تجميع السجلات لمرة واحدة وتخزينها في قاعدة البيانات لفتحها فورياً"), 
            font_name=FONT_NAME_TO_USE, size_hint_y=None, height=dp(25), font_size='11sp', color=[0.8, 0.85, 0.92, 1]
        ))

        default_name = f"تقرير_{datetime.now().strftime('%Y%m%d_%H%M')}"
        txt_report_title = ContextMenuTextInput(
            hint_text=reshape_text_func("أدخل عنوان التقرير / اسم الملف..."),
            text=default_name,
            size_hint_y=None,
            height=dp(42),
            multiline=False
        )
        content.add_widget(txt_report_title)

        btns_row = BoxLayout(size_hint_y=None, height=dp(42), spacing=dp(10))
        pop = Popup(title='', content=content, size_hint=(0.85, 0.48), background_color=[0.1, 0.14, 0.2, 0.96], background='')

        def execute_pre_aggregation(b):
            report_title = txt_report_title.text.strip()
            if not report_title:
                App.get_running_app().show_success_toast("يرجى إدخال اسم صحيح للتقرير!")
                return
            pop.dismiss()
            self.run_background_report_generation(report_title)

        btn_save_export = Button(text=reshape_text_func("حفظ وتصدير"), font_name=FONT_NAME_TO_USE, background_normal='', background_color=SUCCESS_COLOR, bold=True)
        btn_save_export.bind(on_release=execute_pre_aggregation)
        btns_row.add_widget(btn_save_export)

        btn_cancel = Button(text=reshape_text_func("إلغاء"), font_name=FONT_NAME_TO_USE, background_normal='', background_color=DANGER_COLOR)
        btn_cancel.bind(on_release=pop.dismiss)
        btns_row.add_widget(btn_cancel)

        content.add_widget(btns_row)
        pop.open()

    def run_background_report_generation(self, report_title):
        app = App.get_running_app()
        app.show_loading_popup("جاري التجميع لمرة واحدة وحفظ التقرير المسبق...")

        def background_task():
            conn = None
            try:
                all_cfg = ColumnConfigManager.load_settings()
                grp_cfg = all_cfg.get(self.selected_group_for_config, {})
                configured_grouping = grp_cfg.get('grouping', [])

                conn = sqlite3.connect(DB_FILE_PATH, timeout=30.0)
                c = conn.cursor()
                prefix = "".join(ch if ch.isalnum() else "_" for ch in self.selected_group_for_config)
                
                c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != 'system_groups' AND name != 'custom_reports_registry';")
                all_tables = [t[0] for t in c.fetchall()]
                matching = [t for t in all_tables if t.startswith(prefix + "__") or t == prefix]

                dfs = []
                for tbl in matching:
                    try:
                        df_t = pd.read_sql(f"SELECT * FROM [{tbl}]", conn)
                        if not df_t.empty: 
                            dfs.append(df_t)
                    except Exception as err:
                        log_error(f"Error reading table {tbl}: {err}")

                if not dfs:
                    Clock.schedule_once(lambda dt: app.dismiss_loading_popup())
                    Clock.schedule_once(lambda dt: app.show_success_toast("لا توجد سجلات خام لتجميعها في هذه المجموعة!"))
                    return

                Clock.schedule_once(lambda dt: app.update_loading_progress(30, "دمج السجلات وقراءة الأعمدة الديناميكية..."))
                raw_df = pd.concat(dfs, ignore_index=True)

                valid_group_cols = [col for col in configured_grouping if col in raw_df.columns]

                if not valid_group_cols:
                    available_cols = [c for c in raw_df.columns if c not in INTERNAL_SYSTEM_COLUMNS]
                    valid_group_cols = [available_cols[0]] if available_cols else [raw_df.columns[0]]

                for c_col in valid_group_cols:
                    raw_df[c_col] = raw_df[c_col].fillna('-').astype(str).str.strip()

                Clock.schedule_once(lambda dt: app.update_loading_progress(60, "تنفيذ Groupby واحتساب التكرار..."))
                grouped = raw_df.groupby(valid_group_cols, dropna=False).size().reset_index(name='العدد_التكرار')
                grouped = grouped.sort_values(by=valid_group_cols, ascending=True).reset_index(drop=True)

                timestamp_table = datetime.now().strftime('%Y%m%d_%H%M%S')
                target_table_name = f"rpt_{timestamp_table}"

                Clock.schedule_once(lambda dt: app.update_loading_progress(80, "حفظ الجدول في SQLite..."))
                grouped.to_sql(target_table_name, conn, index=False, if_exists='replace')

                c.execute('''CREATE TABLE IF NOT EXISTS custom_reports_registry (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    report_title TEXT,
                    table_name TEXT UNIQUE,
                    group_name TEXT,
                    grouping_cols TEXT,
                    created_at TEXT,
                    record_count INTEGER
                )''')

                c.execute('''INSERT OR REPLACE INTO custom_reports_registry 
                    (report_title, table_name, group_name, grouping_cols, created_at, record_count) 
                    VALUES (?, ?, ?, ?, ?, ?)''', 
                    (report_title, target_table_name, self.selected_group_for_config, json.dumps(valid_group_cols, ensure_ascii=False), datetime.now().strftime('%Y-%m-%d %H:%M:%S'), len(grouped))
                )
                conn.commit()

                Clock.schedule_once(lambda dt: app.update_loading_progress(100, "تم بنجاح!"))
                Clock.schedule_once(lambda dt: app.show_success_toast(f"تم تجميع وحفظ التقرير ({report_title}) بنجاح!"))

            except Exception as e:
                log_error(f"خطأ أثناء التجميع: {e}")
                err_msg = str(e)[:60]
                Clock.schedule_once(lambda dt: app.show_success_toast(f"فشل: {err_msg}"))
            finally:
                if conn:
                    conn.close()
                Clock.schedule_once(lambda dt: app.dismiss_loading_popup(), 0.5)

        threading.Thread(target=background_task, daemon=True).start()

    def open_group_picker_popup(self, inst):
        box = BoxLayout(orientation='vertical', padding=dp(10), spacing=dp(8))
        box.add_widget(Label(text=reshape_text_func("اختيار المجموعة للتخصيص"), font_name=FONT_NAME_TO_USE, bold=True, size_hint_y=None, height=dp(30)))
        sc = ScrollView()
        list_box = BoxLayout(orientation='vertical', spacing=dp(6), size_hint_y=None)
        list_box.bind(minimum_height=list_box.setter('height'))
        pop = Popup(title='', content=box, size_hint=(0.85, 0.55), background_color=[0.1, 0.1, 0.1, 0.95], background='')

        for g_name in ['المجموعة الأولى', 'المجموعة الثانية']:
            btn = Button(text=reshape_text_func(f"{g_name}"), font_name=FONT_NAME_TO_USE, size_hint_y=None, height=dp(42), background_normal='', background_color=PRIMARY_COLOR)
            btn.bind(on_release=lambda b, gn=g_name: [setattr(self, 'selected_group_for_config', gn), setattr(self.btn_current_group_choice, 'text', reshape_text_func(f"{gn}")), pop.dismiss()])
            list_box.add_widget(btn)

        sc.add_widget(list_box)
        box.add_widget(sc)
        pop.open()

    def open_column_selection_subpopup(self, target_type):
        all_settings = ColumnConfigManager.load_settings()
        grp_settings = all_settings.get(self.selected_group_for_config, {'grouping': [], 'details': []})
        current_selected = list(grp_settings.get(target_type, []))
        available_columns = get_group_schema_columns(self.selected_group_for_config)

        content = BoxLayout(orientation='vertical', padding=dp(10), spacing=dp(10))
        type_title = "أعمدة التجميع" if target_type == 'grouping' else "أعمدة التفاصيل"
        content.add_widget(Label(text=reshape_text_func(f"تخصيص: {type_title} - {self.selected_group_for_config}"), font_name=FONT_NAME_TO_USE, bold=True, size_hint_y=None, height=dp(30), color=[1, 0.9, 0.4, 1]))

        search_input = ContextMenuTextInput(hint_text=reshape_text_func("بحث عن اسم عمود..."), size_hint_y=None, height=dp(40), multiline=False)
        content.add_widget(search_input)

        ctrl_bar = BoxLayout(size_hint_y=None, height=dp(35), spacing=dp(10))
        btn_sel_all = Button(text=reshape_text_func("تحديد الكل"), font_name=FONT_NAME_TO_USE, background_normal='', background_color=DETAIL_BTN_COLOR)
        btn_desel_all = Button(text=reshape_text_func("إلغاء الكل"), font_name=FONT_NAME_TO_USE, background_normal='', background_color=DANGER_COLOR)
        ctrl_bar.add_widget(btn_sel_all)
        ctrl_bar.add_widget(btn_desel_all)
        content.add_widget(ctrl_bar)

        sc = ScrollView()
        cols_container = BoxLayout(orientation='vertical', spacing=dp(5), size_hint_y=None)
        cols_container.bind(minimum_height=cols_container.setter('height'))
        
        chosen_order = [c for c in current_selected if c in available_columns]

        def on_toggle_column(col_name, is_active):
            if is_active:
                if col_name not in chosen_order:
                    chosen_order.append(col_name)
            else:
                if col_name in chosen_order:
                    chosen_order.remove(col_name)

        checkbox_widgets = {}

        def populate_list(filter_text=""):
            cols_container.clear_widgets()
            for col in available_columns:
                if filter_text and filter_text not in col:
                    continue
                row_box = BoxLayout(size_hint_y=None, height=dp(36), spacing=dp(8))
                chk = CheckBox(size_hint_x=None, width=dp(40), active=(col in chosen_order))
                checkbox_widgets[col] = chk
                
                chk.bind(active=lambda inst, val, c_name=col: on_toggle_column(c_name, val))
                
                lbl = Label(text=reshape_text_func(col), font_name=FONT_NAME_TO_USE, color=[1, 1, 1, 1], halign='right', valign='middle')
                lbl.bind(size=lambda s, w: s.setter('text_size')(s, (w[0]-dp(10), w[1])))
                btn_pick = Button(text=reshape_text_func("اختيار"), font_name=FONT_NAME_TO_USE, size_hint_x=None, width=dp(60), background_normal='', background_color=PRIMARY_COLOR)
                btn_pick.bind(on_release=lambda b, c=chk: setattr(c, 'active', not c.active))

                row_box.add_widget(chk)
                row_box.add_widget(lbl)
                row_box.add_widget(btn_pick)
                cols_container.add_widget(row_box)

        populate_list()
        search_input.bind(text=lambda i, v: populate_list(v.strip()))

        def do_select_all(b):
            for col, chk in checkbox_widgets.items():
                chk.active = True

        def do_deselect_all(b):
            for col, chk in checkbox_widgets.items():
                chk.active = False
            chosen_order.clear()

        btn_sel_all.bind(on_release=do_select_all)
        btn_desel_all.bind(on_release=do_deselect_all)

        sc.add_widget(cols_container)
        content.add_widget(sc)

        pop = Popup(title='', content=content, size_hint=(0.94, 0.88), background_color=[0.1, 0.1, 0.1, 0.95], background='')

        def save_and_close(b):
            if not chosen_order:
                chosen_order.append(available_columns[0])
            if self.selected_group_for_config not in all_settings:
                all_settings[self.selected_group_for_config] = {}
            all_settings[self.selected_group_for_config][target_type] = list(chosen_order)
            ColumnConfigManager.save_settings(all_settings)
            App.get_running_app().show_success_toast(f"تم حفظ عدد ({len(chosen_order)}) أعمدة بنجاح!")
            pop.dismiss()

        btn_save = Button(text=reshape_text_func("حفظ الإعدادات"), font_name=FONT_NAME_TO_USE, size_hint_y=None, height=dp(42), background_normal='', background_color=DETAIL_BTN_COLOR)
        btn_save.bind(on_release=save_and_close)
        content.add_widget(btn_save)
        pop.open()

    def open_groups_management_popup(self, instance):
        content = BoxLayout(orientation='vertical', padding=dp(10), spacing=dp(10))
        content.add_widget(Label(text=reshape_text_func("إدارة المجموعات وصلاحيات القفل"), font_name=FONT_NAME_TO_USE, bold=True, size_hint_y=None, height=dp(40), color=[1, 1, 1, 1]))
        sc = ScrollView(do_scroll_x=False)
        list_layout = BoxLayout(orientation='vertical', spacing=dp(8), size_hint_y=None)
        list_layout.bind(minimum_height=list_layout.setter('height'))
        pop = Popup(title='', content=content, size_hint=(0.9, 0.75), background_color=[0.1, 0.1, 0.1, 0.95], background='')

        def refresh_groups_list():
            list_layout.clear_widgets()
            try:
                conn = sqlite3.connect(DB_FILE_PATH)
                cursor = conn.cursor()
                cursor.execute("SELECT group_name, is_locked FROM system_groups;")
                for g_name, is_locked in cursor.fetchall():
                    row_box = BoxLayout(size_hint_y=None, height=dp(45), spacing=dp(5))
                    status_text = "مقفلة" if is_locked else "مفتوحة"
                    row_box.add_widget(Label(text=reshape_text_func(f"{g_name} ({status_text})"), font_name=FONT_NAME_TO_USE, size_hint_x=0.5, color=[1, 1, 1, 1]))
                    btn_lock = Button(text=reshape_text_func("فتح" if is_locked else "قفل"), font_name=FONT_NAME_TO_USE, size_hint_x=0.25, background_normal='', background_color=DETAIL_BTN_COLOR if is_locked else DANGER_COLOR, color=[1, 1, 1, 1])
                    btn_lock.bind(on_release=lambda btn, g=g_name, s=is_locked: self.toggle_group_lock(g, s, refresh_groups_list))
                    row_box.add_widget(btn_lock)
                    list_layout.add_widget(row_box)
                conn.close()
            except Exception as e: log_error(e)

        refresh_groups_list()
        sc.add_widget(list_layout)
        content.add_widget(sc)
        btn_close = Button(text=reshape_text_func("إغلاق"), font_name=FONT_NAME_TO_USE, size_hint_y=None, height=dp(40), background_color=PRIMARY_COLOR, background_normal='')
        btn_close.bind(on_release=pop.dismiss)
        content.add_widget(btn_close)
        pop.open()

    def toggle_group_lock(self, group_name, current_status, refresh_callback):
        new_status = 0 if current_status == 1 else 1
        try:
            conn = sqlite3.connect(DB_FILE_PATH)
            conn.cursor().execute("UPDATE system_groups SET is_locked = ? WHERE group_name = ?;", (new_status, group_name))
            conn.commit(); conn.close()
            refresh_callback()
        except Exception as e: log_error(e)

    def open_delete_tables_popup(self, instance):
        content = BoxLayout(orientation='vertical', padding=dp(10), spacing=dp(10))
        content.add_widget(Label(text=reshape_text_func("استعراض أو حذف الجداول والتقارير"), font_name=FONT_NAME_TO_USE, bold=True, size_hint_y=None, height=dp(40), color=[1, 1, 1, 1]))
        sc = ScrollView()
        list_layout = BoxLayout(orientation='vertical', spacing=dp(8), size_hint_y=None)
        list_layout.bind(minimum_height=list_layout.setter('height'))
        pop = Popup(title='', content=content, size_hint=(0.95, 0.8), background_color=[0.1, 0.1, 0.1, 0.95], background='')

        try:
            conn = sqlite3.connect(DB_FILE_PATH)
            cursor = conn.cursor()
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != 'system_groups';")
            tables = cursor.fetchall()
            conn.close()
            for tbl in tables:
                t_name = tbl[0]
                row_box = BoxLayout(size_hint_y=None, height=dp(45), spacing=dp(6))
                
                lbl_name = Label(text=reshape_text_func(t_name), font_name=FONT_NAME_TO_USE, size_hint_x=0.52, color=[1, 1, 1, 1], halign='right', valign='middle')
                lbl_name.bind(size=lambda s, w: s.setter('text_size')(s, (w[0]-dp(6), w[1])))
                row_box.add_widget(lbl_name)

                btn_view = Button(
                    text=reshape_text_func("استعراض"),
                    font_name=FONT_NAME_TO_USE,
                    size_hint_x=0.24,
                    background_normal='',
                    background_color=DETAIL_BTN_COLOR,
                    color=[1, 1, 1, 1],
                    bold=True
                )
                btn_view.bind(on_release=lambda btn, tn=t_name: self.open_table_data_viewer_popup(tn))
                row_box.add_widget(btn_view)

                btn_del = Button(
                    text=reshape_text_func("حذف"),
                    font_name=FONT_NAME_TO_USE,
                    size_hint_x=0.24,
                    background_normal='',
                    background_color=DANGER_COLOR,
                    color=[1, 1, 1, 1],
                    bold=True
                )
                btn_del.bind(on_release=lambda btn, tn=t_name: [pop.dismiss(), self.drop_table(tn)])
                row_box.add_widget(btn_del)

                list_layout.add_widget(row_box)
        except Exception as e: 
            log_error(e)

        sc.add_widget(list_layout)
        content.add_widget(sc)
        btn_close = Button(text=reshape_text_func("إغلاق"), font_name=FONT_NAME_TO_USE, size_hint_y=None, height=dp(40), background_color=PRIMARY_COLOR, background_normal='')
        btn_close.bind(on_release=pop.dismiss)
        content.add_widget(btn_close)
        pop.open()

    def open_table_data_viewer_popup(self, table_name):
        try:
            conn = sqlite3.connect(DB_FILE_PATH)
            df = pd.read_sql_query(f"SELECT * FROM [{table_name}] LIMIT 200;", conn)
            cursor = conn.cursor()
            cursor.execute(f"SELECT COUNT(*) FROM [{table_name}];")
            total_count = cursor.fetchone()[0]
            conn.close()
        except Exception as e:
            log_error(e)
            App.get_running_app().show_success_toast(f"تعذر قراءة بيانات الجدول {table_name}")
            return

        content = BoxLayout(orientation='vertical', padding=dp(10), spacing=dp(8))
        
        lbl_info = Label(
            text=reshape_text_func(f"استعراض الجدول: [{table_name}] - (المعروض: {len(df)} من إجمالي {total_count} سجل)"),
            font_name=FONT_NAME_TO_USE,
            font_size='13sp',
            bold=True,
            color=get_color_from_hex('#FDE047'),
            size_hint_y=None,
            height=dp(30),
            halign='center',
            valign='middle'
        )
        lbl_info.bind(size=lambda s, w: s.setter('text_size')(s, w))
        content.add_widget(lbl_info)

        if df.empty:
            content.add_widget(Label(text=reshape_text_func("الجدول فارغ ولا يحتوي على أي سجلات!"), font_name=FONT_NAME_TO_USE, color=[1, 0.8, 0.8, 1]))
        else:
            col_w = dp(140)
            cols = list(df.columns)
            tot_w = col_w * len(cols)
            display_order = list(reversed(cols))

            table_container = BoxLayout(orientation='vertical', spacing=0)

            header_scroll = ScrollView(size_hint=(1, None), height=dp(38), do_scroll_y=False, bar_width=0)
            header_grid = GridLayout(rows=1, size_hint=(None, None), height=dp(38), width=tot_w, spacing=0)
            for c in display_order:
                cell_h = CustomGridCell(
                    bg_color=HEADER_BG,
                    line_color=get_color_from_hex('#475569'),
                    text=reshape_text_func(str(c)),
                    bold=True,
                    size_hint=(None, None),
                    size=(col_w, dp(38)),
                    color=[1, 1, 1, 1],
                    halign='center',
                    valign='middle'
                )
                header_grid.add_widget(cell_h)
            header_scroll.add_widget(header_grid)
            table_container.add_widget(header_scroll)

            data_scroll = ScrollView(do_scroll_x=True, do_scroll_y=True, bar_width=dp(5), bar_color=[0.2, 0.55, 0.85, 0.8])
            data_grid = GridLayout(cols=len(cols), size_hint=(None, None), width=tot_w, spacing=0)
            data_grid.bind(minimum_height=data_grid.setter('height'))

            data_scroll.bind(scroll_x=lambda inst, val: setattr(header_scroll, 'scroll_x', val))

            for r_idx in range(len(df)):
                row_val = df.iloc[r_idx]
                bg_col = get_color_from_hex('#161D26') if r_idx % 2 == 0 else get_color_from_hex('#1E2530')
                for c in display_order:
                    val = str(row_val.get(c, ''))
                    if val == 'nan' or val.strip() == '':
                        val = '-'
                    cell = CustomGridCell(
                        bg_color=bg_col,
                        line_color=get_color_from_hex('#2D3748'),
                        text=reshape_text_func(val),
                        bold=False,
                        size_hint=(None, None),
                        size=(col_w, dp(32)),
                        color=[0.92, 0.96, 1.0, 1.0],
                        halign='center',
                        valign='middle'
                    )
                    data_grid.add_widget(cell)

            data_scroll.add_widget(data_grid)
            table_container.add_widget(data_scroll)
            content.add_widget(table_container)

        viewer_pop = Popup(
            title='',
            content=content,
            size_hint=(0.95, 0.88),
            background_color=[0.1, 0.12, 0.16, 0.98],
            background=''
        )
        btn_close_viewer = Button(
            text=reshape_text_func("إغلاق الاستعراض"),
            font_name=FONT_NAME_TO_USE,
            size_hint_y=None,
            height=dp(40),
            background_color=PRIMARY_COLOR,
            background_normal='',
            bold=True
        )
        btn_close_viewer.bind(on_release=viewer_pop.dismiss)
        content.add_widget(btn_close_viewer)
        viewer_pop.open()

    def drop_table(self, table_name):
        try:
            conn = sqlite3.connect(DB_FILE_PATH)
            cursor = conn.cursor()
            cursor.execute(f"DROP TABLE IF EXISTS [{table_name}];")
            if table_name != 'custom_reports_registry':
                cursor.execute("DELETE FROM custom_reports_registry WHERE table_name = ?;", (table_name,))
            conn.commit(); conn.close()
            App.get_running_app().show_success_toast(f"تم حذف الجدول {table_name} بنجاح!")
        except Exception as e: log_error(e)

# ==============================================================================
# الشاشة الرابعة: شاشة استعراض السجلات المطابقة - سجل خام (RawRecordsScreen)
# ==============================================================================
class RawRecordsScreen(Screen):
    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.matched_df = pd.DataFrame()
        self.display_columns = []
        self.current_page = 1
        self.rows_per_page = 25
        self.total_pages = 1
        self.criteria_title = ""
        self.build_ui()

    def build_ui(self):
        self.root_layout = BoxLayout(orientation='vertical', spacing=0)
        with self.root_layout.canvas.before:
            Color(0.08, 0.10, 0.14, 1)
            self.bg_root = Rectangle(pos=self.root_layout.pos, size=self.root_layout.size)
        self.root_layout.bind(pos=lambda s, v: setattr(self.bg_root, 'pos', s.pos), size=lambda s, v: setattr(self.bg_root, 'size', s.size))

        self.top_bar = BoxLayout(size_hint_y=None, height=dp(52), spacing=dp(6), padding=[dp(8), dp(4), dp(8), dp(4)])
        with self.top_bar.canvas.before:
            Color(*PRIMARY_COLOR)
            self.top_rect = Rectangle(pos=self.top_bar.pos, size=self.top_bar.size)
        self.top_bar.bind(pos=lambda s, v: setattr(self.top_rect, 'pos', s.pos), size=lambda s, v: setattr(self.top_rect, 'size', s.size))

        btn_back = Button(
            text=reshape_text_func("⬅ العودة"),
            font_name=FONT_NAME_TO_USE,
            size_hint=(None, None),
            size=(dp(90), dp(42)),
            background_normal='',
            background_color=[0.25, 0.32, 0.42, 1],
            bold=True
        )
        btn_back.bind(on_release=lambda x: App.get_running_app().switch_to_screen("analytics"))
        self.top_bar.add_widget(btn_back)

        self.lbl_title = Label(
            text=reshape_text_func("استعراض السجلات المطابقة"),
            font_name=FONT_NAME_TO_USE,
            font_size='13sp',
            bold=True,
            color=get_color_from_hex('#FDE047'),
            halign='center',
            valign='middle'
        )
        self.lbl_title.bind(size=lambda s, w: s.setter('text_size')(s, w))
        self.top_bar.add_widget(self.lbl_title)

        btn_export = Button(
            text=reshape_text_func("تصدير Excel"),
            font_name=FONT_NAME_TO_USE,
            size_hint=(None, None),
            size=(dp(110), dp(42)),
            background_normal='',
            background_color=SUCCESS_COLOR,
            bold=True
        )
        btn_export.bind(on_release=self.export_records_to_excel)
        self.top_bar.add_widget(btn_export)

        self.root_layout.add_widget(self.top_bar)

        table_container = BoxLayout(orientation='vertical', spacing=0)

        self.header_scroll = ScrollView(size_hint=(1, None), height=dp(42), do_scroll_y=False, bar_width=0)
        self.header_grid = GridLayout(rows=1, size_hint=(None, None), height=dp(42), spacing=0)
        self.header_scroll.add_widget(self.header_grid)

        self.data_scroll = ScrollView(do_scroll_x=True, do_scroll_y=True, bar_width=dp(6), bar_color=[0.2, 0.55, 0.85, 0.8])
        self.data_grid = GridLayout(cols=1, size_hint=(None, None), spacing=0)
        self.data_grid.bind(minimum_height=self.data_grid.setter('height'))
        self.data_scroll.add_widget(self.data_grid)

        self.data_scroll.bind(scroll_x=lambda inst, val: setattr(self.header_scroll, 'scroll_x', val))

        table_container.add_widget(self.header_scroll)
        table_container.add_widget(self.data_scroll)
        self.root_layout.add_widget(table_container)

        pag_bar = BoxLayout(size_hint_y=None, height=dp(46), spacing=dp(4), padding=[dp(4), dp(4), dp(4), dp(4)])
        with pag_bar.canvas.before:
            Color(0.12, 0.16, 0.22, 1)
            self.pag_rect = Rectangle(pos=pag_bar.pos, size=pag_bar.size)
        pag_bar.bind(pos=lambda s, v: setattr(self.pag_rect, 'pos', s.pos), size=lambda s, v: setattr(self.pag_rect, 'size', s.size))

        self.btn_first = Button(text=reshape_text_func("|«"), font_name=FONT_NAME_TO_USE, size_hint_x=0.10, background_normal='', background_color=PRIMARY_COLOR)
        self.btn_first.bind(on_release=lambda x: self.go_to_page(1))
        pag_bar.add_widget(self.btn_first)

        self.btn_prev = Button(text=reshape_text_func("« السابق"), font_name=FONT_NAME_TO_USE, size_hint_x=0.18, background_normal='', background_color=PRIMARY_COLOR)
        self.btn_prev.bind(on_release=lambda x: self.go_to_page(self.current_page - 1))
        pag_bar.add_widget(self.btn_prev)

        self.lbl_page_status = Label(text="1 of 1", font_name=FONT_NAME_TO_USE, color=[0.9, 0.95, 1, 1], bold=True, size_hint_x=0.22, halign='center', valign='middle')
        pag_bar.add_widget(self.lbl_page_status)

        self.btn_next = Button(text=reshape_text_func("التالي »"), font_name=FONT_NAME_TO_USE, size_hint_x=0.18, background_normal='', background_color=PRIMARY_COLOR)
        self.btn_next.bind(on_release=lambda x: self.go_to_page(self.current_page + 1))
        pag_bar.add_widget(self.btn_next)

        self.btn_last = Button(text=reshape_text_func("»|"), font_name=FONT_NAME_TO_USE, size_hint_x=0.10, background_normal='', background_color=PRIMARY_COLOR)
        self.btn_last.bind(on_release=lambda x: self.go_to_page(self.total_pages))
        pag_bar.add_widget(self.btn_last)

        btn_quick_7 = Button(text="7", font_name=FONT_NAME_TO_USE, size_hint_x=0.08, background_normal='', background_color=DETAIL_BTN_COLOR)
        btn_quick_7.bind(on_release=lambda x: self.go_to_page(7))
        pag_bar.add_widget(btn_quick_7)

        self.txt_go_page = ContextMenuTextInput(hint_text="Go", multiline=False, size_hint_x=0.10, halign='center')
        pag_bar.add_widget(self.txt_go_page)
        
        btn_go = Button(text=reshape_text_func("انتقال"), font_name=FONT_NAME_TO_USE, size_hint_x=0.14, background_normal='', background_color=ACCENT_COLOR)
        def do_go_jump(b):
            try:
                p_num = int(self.txt_go_page.text.strip())
                self.go_to_page(p_num)
            except: pass
        btn_go.bind(on_release=do_go_jump)
        pag_bar.add_widget(btn_go)

        self.root_layout.add_widget(pag_bar)
        self.add_widget(self.root_layout)

    def load_data(self, df_records, display_columns, criteria_title=""):
        self.matched_df = df_records.copy().reset_index(drop=True)
        self.display_columns = display_columns
        self.criteria_title = criteria_title
        total_records = len(self.matched_df)
        self.lbl_title.text = reshape_text_func(f"استعراض السجلات المطابقة ({total_records} سجل خام)")
        self.current_page = 1
        self.paginate_and_render()

    def paginate_and_render(self):
        self.header_grid.clear_widgets()
        self.data_grid.clear_widgets()
        if self.matched_df.empty or not self.display_columns:
            self.lbl_page_status.text = "0 of 0"
            return

        total_rows = len(self.matched_df)
        self.rows_per_page = 25
        self.total_pages = max(1, (total_rows + self.rows_per_page - 1) // self.rows_per_page)

        if self.current_page > self.total_pages: self.current_page = self.total_pages
        if self.current_page < 1: self.current_page = 1

        self.lbl_page_status.text = f"{self.current_page} of {self.total_pages}"

        start_i = (self.current_page - 1) * self.rows_per_page
        end_i = start_i + self.rows_per_page
        page_slice = self.matched_df.iloc[start_i:end_i].copy().reset_index(drop=True)

        col_w = dp(145)
        tot_w = col_w * len(self.display_columns)

        self.header_grid.width = self.data_grid.width = tot_w
        self.data_grid.cols = len(self.display_columns)

        render_order = list(reversed(self.display_columns))

        for col_name in render_order:
            lbl_h = CustomGridCell(
                bg_color=HEADER_BG,
                line_color=get_color_from_hex('#475569'),
                text=reshape_text_func(col_name),
                bold=True,
                size_hint=(None, None),
                size=(col_w, dp(42)),
                color=[1, 1, 1, 1],
                halign='center',
                valign='middle'
            )
            self.header_grid.add_widget(lbl_h)

        row_height = dp(35)
        color_row_odd = get_color_from_hex('#1E2530')
        color_row_even = get_color_from_hex('#161D26')

        for r_idx in range(len(page_slice)):
            row_data = page_slice.iloc[r_idx]
            bg_current = color_row_even if r_idx % 2 == 0 else color_row_odd

            for col_name in render_order:
                val = str(row_data.get(col_name, ''))
                if val == 'nan' or val.strip() == '':
                    val = '-'

                cell = CustomGridCell(
                    bg_color=bg_current,
                    has_top=True,
                    has_bottom=True,
                    line_color=get_color_from_hex('#2D3748'),
                    text=reshape_text_func(val),
                    bold=False,
                    size_hint=(None, None),
                    size=(col_w, row_height),
                    color=[0.92, 0.96, 1.0, 1.0],
                    halign='center',
                    valign='middle'
                )
                self.data_grid.add_widget(cell)

    def go_to_page(self, page_number):
        if 1 <= page_number <= self.total_pages:
            self.current_page = page_number
            self.paginate_and_render()

    def export_records_to_excel(self, inst):
        if self.matched_df.empty:
            App.get_running_app().show_success_toast("لا توجد بيانات متاحة للتصدير!")
            return

        App.get_running_app().show_loading_popup("جاري تصدير السجلات الخام...")

        def export_task():
            try:
                wb = openpyxl.Workbook()
                ws = wb.active
                ws.title = "Raw Matched Records"
                ws.sheet_view.rightToLeft = True

                headers = self.display_columns
                ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=len(headers))
                title_c = ws.cell(row=1, column=1, value=f"تقرير استعراض السجلات الخام المطابقة ({len(self.matched_df)} سجل)")
                title_c.font = Font(name='Arial', size=13, bold=True, color="FFFFFF")
                title_c.fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
                title_c.alignment = Alignment(horizontal="center", vertical="center")
                ws.row_dimensions[1].height = 35

                header_fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
                header_font = Font(name='Arial', size=11, bold=True, color="FFFFFF")
                thin_border = Border(
                    left=Side(style='thin', color='CBD5E1'),
                    right=Side(style='thin', color='CBD5E1'),
                    top=Side(style='thin', color='CBD5E1'),
                    bottom=Side(style='thin', color='CBD5E1')
                )

                for c_idx, h in enumerate(headers, 1):
                    c = ws.cell(row=2, column=c_idx, value=h)
                    c.font = header_font
                    c.fill = header_fill
                    c.border = thin_border
                    c.alignment = Alignment(horizontal="center", vertical="center")

                cur_r = 3
                for _, row_data in self.matched_df.iterrows():
                    for c_idx, h in enumerate(headers, 1):
                        val = row_data[h] if (h in row_data and pd.notna(row_data[h])) else "-"
                        cell = ws.cell(row=cur_r, column=c_idx, value=val)
                        cell.border = thin_border
                        cell.alignment = Alignment(horizontal="center", vertical="center")
                    cur_r += 1

                timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
                out_path = os.path.join(DEFAULT_EXCEL_DIR, f"Raw_Records_{timestamp}.xlsx")
                wb.save(out_path)

                Clock.schedule_once(lambda dt: App.get_running_app().dismiss_loading_popup())
                Clock.schedule_once(lambda dt: App.get_running_app().show_success_toast("تم تصدير السجلات الخام بنجاح!"))
            except Exception as e:
                log_error(e)
                Clock.schedule_once(lambda dt: App.get_running_app().dismiss_loading_popup())
                Clock.schedule_once(lambda dt: App.get_running_app().show_success_toast("فشل أثناء تصدير ملف Excel!"))

        threading.Thread(target=export_task, daemon=True).start()

# ==============================================================================
# الشاشة الثالثة: شاشة التحليل والبيانات المحسّنة (AnalyticsScreen)
# ==============================================================================
class AnalyticsScreen(Screen):
    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.active_report_title = "لم يتم اختيار تقرير"
        self.active_report_table = None
        self.grouping_columns = []
        self.current_group_name = 'المجموعة الثانية'
        self.detail_columns = []
        
        self.full_grouped_df = pd.DataFrame()
        self.grouped_df = pd.DataFrame()
        self.selected_filter_items = set()
        self.display_columns = []
        
        self.search_target_col = None
        self.search_debounce_event = None

        self.current_page = 1
        self.rows_per_page = 25
        self.total_pages = 1

        self.build_ui()

    def build_ui(self):
        self.root_layout = BoxLayout(orientation='vertical', spacing=0)
        
        # =========================================================================
        # الشريط العلوي المطور (منظم في سطرين لضمان عدم اختفاء الأزرار على الهواتف)
        # =========================================================================
        self.top_control_panel = BoxLayout(
            orientation='vertical',
            size_hint_y=None,
            height=dp(94),
            spacing=dp(4),
            padding=[dp(6), dp(4), dp(6), dp(4)]
        )
        with self.top_control_panel.canvas.before:
            Color(*PRIMARY_COLOR)
            self.tcp_rect = Rectangle(pos=self.top_control_panel.pos, size=self.top_control_panel.size)
        self.top_control_panel.bind(
            pos=lambda s, v: setattr(self.tcp_rect, 'pos', s.pos),
            size=lambda s, v: setattr(self.tcp_rect, 'size', s.size)
        )

        # السطر 1: أزرار التحكم الرئيسية وعنوان التقرير
        row_actions = BoxLayout(size_hint_y=None, height=dp(40), spacing=dp(6))

        btn_back = Button(
            text=reshape_text_func("⬅ العودة"),
            font_name=FONT_NAME_TO_USE,
            size_hint=(None, 1),
            width=dp(75),
            background_normal='',
            background_color=[0.25, 0.32, 0.42, 1],
            bold=True
        )
        btn_back.bind(on_release=lambda x: App.get_running_app().switch_to_screen("migration"))
        row_actions.add_widget(btn_back)

        btn_pick_report = Button(
            text=reshape_text_func("اختيار التقرير"), 
            font_name=FONT_NAME_TO_USE, 
            size_hint=(None, 1), 
            width=dp(110), 
            background_normal='', 
            background_color=DETAIL_BTN_COLOR,
            bold=True
        )
        btn_pick_report.bind(on_release=self.open_reports_registry_dialog)
        row_actions.add_widget(btn_pick_report)

        self.lbl_title_dynamic = Label(
            text=reshape_text_func("التقرير الحالي: -"),
            font_name=FONT_NAME_TO_USE,
            color=[1, 1, 1, 1],
            bold=True,
            font_size='11sp',
            halign='center',
            valign='middle',
            size_hint=(1, 1)
        )
        self.lbl_title_dynamic.bind(size=lambda s, w: s.setter('text_size')(s, w))
        row_actions.add_widget(self.lbl_title_dynamic)

        btn_export = Button(
            text=reshape_text_func("تصدير Excel"),
            font_name=FONT_NAME_TO_USE,
            size_hint=(None, 1),
            width=dp(95),
            background_normal='',
            background_color=SUCCESS_COLOR,
            bold=True
        )
        btn_export.bind(on_release=self.export_grouped_to_excel)
        row_actions.add_widget(btn_export)

        self.top_control_panel.add_widget(row_actions)

        # السطر 2: شريط البحث الشامل (يمتد بكامل عرض الشاشة ولا يخرج أبداً)
        self.search_container = BoxLayout(
            size_hint=(1, None),
            height=dp(40),
            spacing=dp(4)
        )
        with self.search_container.canvas.before:
            Color(0.12, 0.16, 0.22, 1)
            self.sc_rect = RoundedRectangle(pos=self.search_container.pos, size=self.search_container.size, radius=[dp(4)])
        self.search_container.bind(
            pos=lambda s, v: setattr(self.sc_rect, 'pos', s.pos),
            size=lambda s, v: setattr(self.sc_rect, 'size', s.size)
        )

        # 1. زر تفريغ البحث
        self.btn_clear_search = Button(
            text="✕",
            font_name=FONT_NAME_TO_USE,
            bold=True,
            font_size='13sp',
            size_hint=(None, 1),
            width=dp(36),
            background_normal='',
            background_color=[0.3, 0.35, 0.45, 1],
            color=[1, 1, 1, 1]
        )
        self.btn_clear_search.bind(on_release=self.clear_search_filter)
        self.search_container.add_widget(self.btn_clear_search)

        # 2. مربع إدخال نص البحث
        self.txt_filter_search = ContextMenuTextInput(
            hint_text=reshape_text_func("أدخل الرمز أو الصنف للبحث..."),
            font_name=FONT_NAME_TO_USE,
            multiline=False,
            size_hint=(0.48, 1),
            background_normal='',
            background_active='',
            background_color=[0.96, 0.97, 0.98, 1],
            foreground_color=[0.1, 0.15, 0.2, 1],
            hint_text_color=[0.45, 0.48, 0.52, 1],
            font_size='12sp',
            halign='right',
            padding=[dp(8), dp(10), dp(8), dp(8)]
        )
        self.txt_filter_search.bind(on_text_validate=self.execute_search_action)
        self.txt_filter_search.bind(text=self.on_search_text_changed)
        self.search_container.add_widget(self.txt_filter_search)

        # 3. قائمة اختيار عمود البحث
        self.spin_search_col = Spinner(
            text=reshape_text_func("الكل"),
            values=[reshape_text_func("الكل")],
            font_name=FONT_NAME_TO_USE,
            font_size='11sp',
            size_hint=(0.28, 1),
            background_normal='',
            background_color=[0.22, 0.29, 0.40, 1],
            color=[1, 1, 1, 1]
        )
        self.spin_search_col.bind(text=self.on_search_scope_changed)
        self.search_container.add_widget(self.spin_search_col)

        # 4. زر البحث والفلترة المتقدمة
        self.btn_search_trigger = Button(
            text=reshape_text_func("بحث"),
            font_name=FONT_NAME_TO_USE,
            bold=True,
            font_size='12sp',
            size_hint=(0.20, 1),
            background_normal='',
            background_color=ACCENT_COLOR,
            color=[1, 1, 1, 1]
        )
        self.btn_search_trigger.bind(on_release=self.on_search_button_pressed)
        self.search_container.add_widget(self.btn_search_trigger)

        self.top_control_panel.add_widget(self.search_container)
        self.root_layout.add_widget(self.top_control_panel)

        # حاوية جدول البيانات
        table_container = BoxLayout(orientation='vertical', spacing=0)
        
        self.header_scroll = ScrollView(size_hint=(1, None), height=dp(42), do_scroll_y=False, bar_width=0)
        self.header_grid = GridLayout(rows=1, size_hint=(None, None), height=dp(42), spacing=0)
        self.header_scroll.add_widget(self.header_grid)

        self.data_scroll = ScrollView(do_scroll_x=True, do_scroll_y=True, bar_width=dp(6), bar_color=[0.3, 0.4, 0.5, 0.8])
        self.data_grid = GridLayout(cols=1, size_hint=(None, None), spacing=0)
        self.data_grid.bind(minimum_height=self.data_grid.setter('height'))
        self.data_scroll.add_widget(self.data_grid)
        self.data_scroll.bind(scroll_x=lambda inst, val: setattr(self.header_scroll, 'scroll_x', val))

        table_container.add_widget(self.header_scroll)
        table_container.add_widget(self.data_scroll)
        self.root_layout.add_widget(table_container)

        # شريط التنقل السفلي
        pag_bar = BoxLayout(size_hint_y=None, height=dp(46), spacing=dp(4), padding=[dp(4), dp(4), dp(4), dp(4)])
        with pag_bar.canvas.before:
            Color(0.92, 0.94, 0.97, 1)
            self.pag_rect = Rectangle(pos=pag_bar.pos, size=pag_bar.size)
        pag_bar.bind(pos=lambda s, v: setattr(self.pag_rect, 'pos', s.pos), size=lambda s, v: setattr(self.pag_rect, 'size', s.size))

        self.btn_first = Button(text=reshape_text_func("|«"), font_name=FONT_NAME_TO_USE, size_hint_x=0.10, background_normal='', background_color=PRIMARY_COLOR)
        self.btn_first.bind(on_release=lambda x: self.go_to_page(1))
        pag_bar.add_widget(self.btn_first)

        self.btn_prev = Button(text=reshape_text_func("« السابق"), font_name=FONT_NAME_TO_USE, size_hint_x=0.18, background_normal='', background_color=PRIMARY_COLOR)
        self.btn_prev.bind(on_release=lambda x: self.go_to_page(self.current_page - 1))
        pag_bar.add_widget(self.btn_prev)

        self.lbl_page_status = Label(text="1 of 1", font_name=FONT_NAME_TO_USE, color=[0.1, 0.2, 0.3, 1], bold=True, size_hint_x=0.22, halign='center', valign='middle')
        pag_bar.add_widget(self.lbl_page_status)

        self.btn_next = Button(text=reshape_text_func("التالي »"), font_name=FONT_NAME_TO_USE, size_hint_x=0.18, background_normal='', background_color=PRIMARY_COLOR)
        self.btn_next.bind(on_release=lambda x: self.go_to_page(self.current_page + 1))
        pag_bar.add_widget(self.btn_next)

        self.btn_last = Button(text=reshape_text_func("»|"), font_name=FONT_NAME_TO_USE, size_hint_x=0.10, background_normal='', background_color=PRIMARY_COLOR)
        self.btn_last.bind(on_release=lambda x: self.go_to_page(self.total_pages))
        pag_bar.add_widget(self.btn_last)

        btn_quick_7 = Button(text="7", font_name=FONT_NAME_TO_USE, size_hint_x=0.08, background_normal='', background_color=DETAIL_BTN_COLOR)
        btn_quick_7.bind(on_release=lambda x: self.go_to_page(7))
        pag_bar.add_widget(btn_quick_7)

        self.txt_go_page = ContextMenuTextInput(hint_text="Go", multiline=False, size_hint_x=0.10, halign='center')
        pag_bar.add_widget(self.txt_go_page)
        
        btn_go = Button(text=reshape_text_func("انتقال"), font_name=FONT_NAME_TO_USE, size_hint_x=0.14, background_normal='', background_color=ACCENT_COLOR)
        def do_go_jump(b):
            try:
                p_num = int(self.txt_go_page.text.strip())
                self.go_to_page(p_num)
            except: pass
        btn_go.bind(on_release=do_go_jump)
        pag_bar.add_widget(btn_go)

        self.root_layout.add_widget(pag_bar)
        self.add_widget(self.root_layout)

    def on_enter(self):
        if self.grouped_df.empty:
            self.load_latest_registered_report()

    def open_reports_registry_dialog(self, inst):
        content = BoxLayout(orientation='vertical', padding=dp(10), spacing=dp(10))
        content.add_widget(Label(
            text=reshape_text_func("عناوين التحليل والتقارير المجهزة مسبقاً"), 
            font_name=FONT_NAME_TO_USE, bold=True, size_hint_y=None, height=dp(35), color=[1, 1, 1, 1]
        ))
        sc = ScrollView()
        list_box = BoxLayout(orientation='vertical', spacing=dp(8), size_hint_y=None)
        list_box.bind(minimum_height=list_box.setter('height'))
        pop = Popup(title='', content=content, size_hint=(0.88, 0.65), background_color=[0.1, 0.1, 0.1, 0.95], background='')

        try:
            conn = sqlite3.connect(DB_FILE_PATH)
            c = conn.cursor()
            c.execute('''CREATE TABLE IF NOT EXISTS custom_reports_registry (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                report_title TEXT,
                table_name TEXT UNIQUE,
                group_name TEXT,
                grouping_cols TEXT,
                created_at TEXT,
                record_count INTEGER
            )''')
            c.execute("SELECT report_title, table_name, group_name, grouping_cols, created_at, record_count FROM custom_reports_registry ORDER BY id DESC;")
            reports = c.fetchall()
            conn.close()

            if reports:
                for r_title, t_name, g_name, g_cols_json, c_date, r_count in reports:
                    btn_text = f"{r_title} [{g_name}] ({r_count} صف) - {c_date}"
                    btn = Button(
                        text=reshape_text_func(btn_text), 
                        font_name=FONT_NAME_TO_USE, 
                        size_hint_y=None, 
                        height=dp(45), 
                        background_normal='', 
                        background_color=PRIMARY_COLOR, 
                        color=[1, 1, 1, 1],
                        halign='right'
                    )
                    btn.bind(on_release=lambda b, tn=t_name, rt=r_title, gn=g_name, gj=g_cols_json: [
                        pop.dismiss(), 
                        self.load_report_from_db(tn, rt, gn, gj)
                    ])
                    list_box.add_widget(btn)
            else:
                list_box.add_widget(Label(
                    text=reshape_text_func("لا توجد تقارير مجهزة مسبقاً! قم بإنشائها من شاشة الإعدادات"), 
                    font_name=FONT_NAME_TO_USE, color=[1, 0.8, 0.4, 1]
                ))
        except Exception as e:
            log_error(e)

        sc.add_widget(list_box)
        content.add_widget(sc)
        btn_close = Button(text=reshape_text_func("إغلاق"), font_name=FONT_NAME_TO_USE, size_hint_y=None, height=dp(40), background_color=DANGER_COLOR, background_normal='')
        btn_close.bind(on_release=pop.dismiss)
        content.add_widget(btn_close)
        pop.open()

    def load_latest_registered_report(self):
        try:
            conn = sqlite3.connect(DB_FILE_PATH)
            c = conn.cursor()
            c.execute('''CREATE TABLE IF NOT EXISTS custom_reports_registry (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                report_title TEXT,
                table_name TEXT UNIQUE,
                group_name TEXT,
                grouping_cols TEXT,
                created_at TEXT,
                record_count INTEGER
            )''')
            c.execute("SELECT report_title, table_name, group_name, grouping_cols FROM custom_reports_registry ORDER BY id DESC LIMIT 1;")
            row = c.fetchone()
            conn.close()
            if row:
                self.load_report_from_db(row[1], row[0], row[2], row[3])
            else:
                self.finish_analysis_empty()
        except Exception as e:
            log_error(e)

    def load_report_from_db(self, table_name, report_title, group_name, grouping_cols_json):
        try:
            conn = sqlite3.connect(DB_FILE_PATH)
            self.full_grouped_df = pd.read_sql(f"SELECT * FROM [{table_name}]", conn)
            conn.close()

            self.active_report_title = report_title
            self.active_report_table = table_name
            self.current_group_name = group_name

            try:
                self.grouping_columns = json.loads(grouping_cols_json)
            except:
                self.grouping_columns = [c for c in self.full_grouped_df.columns if c != 'العدد_التكرار']

            all_cfg = ColumnConfigManager.load_settings()
            grp_cfg = all_cfg.get(self.current_group_name, {})
            self.detail_columns = grp_cfg.get('details', [])

            self.grouped_df = self.full_grouped_df.copy()
            if self.grouping_columns:
                first_col = self.grouping_columns[0]
                self.selected_filter_items = set(self.full_grouped_df[first_col].dropna().unique().astype(str).tolist())
            
            self.finish_analysis_success()
        except Exception as e:
            log_error(e)
            App.get_running_app().show_success_toast("فشل في تحميل جدول التقرير المحدد!")

    def finish_analysis_empty(self):
        self.lbl_title_dynamic.text = reshape_text_func("لا توجد بيانات جاهزة للعرض")
        self.header_grid.clear_widgets()
        self.data_grid.clear_widgets()
        self.lbl_page_status.text = "0 of 0"

    def finish_analysis_success(self):
        self.update_search_scope_options()
        cols_str = " | ".join(self.grouping_columns)
        self.lbl_title_dynamic.text = reshape_text_func(f"{self.active_report_title} ({len(self.grouping_columns)} أعمدة: {cols_str})")

        self.display_columns = list(self.grouping_columns) + ['العدد_التكرار', 'التفاصيل']
        self.current_page = 1
        self.paginate_and_render()

    def update_search_scope_options(self):
        options = [reshape_text_func("الكل")]
        for c in self.grouping_columns:
            options.append(reshape_text_func(c))
        self.spin_search_col.values = options
        self.spin_search_col.text = reshape_text_func("الكل")
        self.search_target_col = None

    def on_search_scope_changed(self, spinner, text):
        selected = text.strip()
        all_reshaped = reshape_text_func("الكل")
        if selected == all_reshaped:
            self.search_target_col = None
        else:
            for col in self.grouping_columns:
                if reshape_text_func(col) == selected:
                    self.search_target_col = col
                    break
        if self.txt_filter_search.text.strip():
            self.execute_search_action(show_toast=False)

    def on_search_text_changed(self, instance, value):
        if self.search_debounce_event:
            self.search_debounce_event.cancel()
        self.search_debounce_event = Clock.schedule_once(lambda dt: self.execute_search_action(show_toast=False), 0.35)

    def execute_search_action(self, *args, show_toast=True):
        query = self.txt_filter_search.text.strip().lower()
        if self.full_grouped_df.empty or not self.grouping_columns:
            return

        if not query:
            self.clear_search_filter()
            return

        target_cols = [self.search_target_col] if self.search_target_col else self.grouping_columns

        mask = pd.Series(False, index=self.full_grouped_df.index)
        for col in target_cols:
            if col in self.full_grouped_df.columns:
                col_match = self.full_grouped_df[col].astype(str).str.lower().str.contains(query, regex=False, na=False)
                mask = mask | col_match

        filtered = self.full_grouped_df[mask].copy().reset_index(drop=True)

        if not filtered.empty:
            self.grouped_df = filtered
            self.current_page = 1
            self.paginate_and_render()
            if show_toast:
                App.get_running_app().show_success_toast(f"تم العثور على {len(filtered)} سجل مطابق")
        else:
            if show_toast:
                App.get_running_app().show_success_toast("لم يتم العثور على نتائج مطابقة للبحث!")

    def clear_search_filter(self, *args):
        if hasattr(self, 'txt_filter_search'):
            self.txt_filter_search.text = ""
        if not self.full_grouped_df.empty:
            self.grouped_df = self.full_grouped_df.copy().reset_index(drop=True)
            self.current_page = 1
            self.paginate_and_render()

    def on_search_button_clicked(self, instance):
        query = self.txt_filter_search.text.strip()
        if query:
            self.execute_search_action(show_toast=True)
        else:
            self.open_first_col_filter_popup(instance)

    on_search_button_pressed = on_search_button_clicked

    def open_first_col_filter_popup(self, inst):
        if self.full_grouped_df.empty or not self.grouping_columns:
            return

        first_col = self.grouping_columns[0]
        all_unique_vals = sorted(self.full_grouped_df[first_col].dropna().unique().astype(str).tolist())
        
        if not self.selected_filter_items:
            self.selected_filter_items = set(all_unique_vals)

        temp_selected = set(self.selected_filter_items)

        content = BoxLayout(orientation='vertical', padding=dp(12), spacing=dp(8))
        lbl_title = Label(
            text=reshape_text_func(f"فلترة البيانات حسب: {first_col}"),
            font_name=FONT_NAME_TO_USE,
            font_size='14sp',
            bold=True,
            size_hint_y=None,
            height=dp(30),
            color=get_color_from_hex('#FDE047')
        )
        content.add_widget(lbl_title)

        txt_search = ContextMenuTextInput(
            hint_text=reshape_text_func("بحث عن كود البند..."),
            size_hint_y=None,
            height=dp(38),
            multiline=False
        )
        content.add_widget(txt_search)

        ctrl_box = BoxLayout(size_hint_y=None, height=dp(34), spacing=dp(8))
        btn_all = Button(text=reshape_text_func("تحديد الكل"), font_name=FONT_NAME_TO_USE, background_normal='', background_color=DETAIL_BTN_COLOR)
        btn_clear = Button(text=reshape_text_func("إلغاء الكل"), font_name=FONT_NAME_TO_USE, background_normal='', background_color=DANGER_COLOR)
        ctrl_box.add_widget(btn_all)
        ctrl_box.add_widget(btn_clear)
        content.add_widget(ctrl_box)

        sc = ScrollView(do_scroll_x=False, bar_width=dp(5))
        list_layout = BoxLayout(orientation='vertical', spacing=dp(4), size_hint_y=None)
        list_layout.bind(minimum_height=list_layout.setter('height'))

        checkbox_refs = {}

        def populate_items(filter_text=""):
            list_layout.clear_widgets()
            checkbox_refs.clear()
            for val in all_unique_vals:
                if filter_text and filter_text.lower() not in val.lower():
                    continue
                
                row = BoxLayout(size_hint_y=None, height=dp(34), spacing=dp(8))
                chk = CheckBox(size_hint_x=None, width=dp(40), active=(val in temp_selected))
                checkbox_refs[val] = chk

                def on_check(instance, is_active, v=val):
                    if is_active:
                        temp_selected.add(v)
                    else:
                        temp_selected.discard(v)

                chk.bind(active=on_check)

                lbl_v = Label(text=reshape_text_func(val), font_name=FONT_NAME_TO_USE, halign='right', valign='middle')
                lbl_v.bind(size=lambda s, w: s.setter('text_size')(s, (w[0]-dp(10), w[1])))

                row.add_widget(chk)
                row.add_widget(lbl_v)
                list_layout.add_widget(row)

        populate_items()
        txt_search.bind(text=lambda i, v: populate_items(v.strip()))

        def do_select_all(b):
            for v, chk in checkbox_refs.items():
                chk.active = True
                temp_selected.add(v)

        def do_deselect_all(b):
            for chk in checkbox_refs.values():
                chk.active = False
            temp_selected.clear()

        btn_all.bind(on_release=do_select_all)
        btn_clear.bind(on_release=do_deselect_all)

        sc.add_widget(list_layout)
        content.add_widget(sc)

        actions = BoxLayout(size_hint_y=None, height=dp(42), spacing=dp(8))
        pop = Popup(title='', content=content, size_hint=(0.88, 0.78), background_color=[0.1, 0.14, 0.2, 0.96], background='')

        def apply_filter(b):
            self.selected_filter_items = set(temp_selected)
            self.apply_first_col_filter()
            pop.dismiss()

        btn_apply = Button(text=reshape_text_func("تطبيق الفلترة"), font_name=FONT_NAME_TO_USE, background_normal='', background_color=SUCCESS_COLOR, bold=True)
        btn_apply.bind(on_release=apply_filter)

        btn_cancel = Button(text=reshape_text_func("إلغاء"), font_name=FONT_NAME_TO_USE, background_normal='', background_color=DANGER_COLOR)
        btn_cancel.bind(on_release=pop.dismiss)

        actions.add_widget(btn_apply)
        actions.add_widget(btn_cancel)
        content.add_widget(actions)
        pop.open()

    def apply_first_col_filter(self):
        first_col = self.grouping_columns[0] if self.grouping_columns else 'البند التعريفي'
        if self.full_grouped_df.empty:
            return

        if self.selected_filter_items:
            self.grouped_df = self.full_grouped_df[
                self.full_grouped_df[first_col].astype(str).isin(self.selected_filter_items)
            ].copy().reset_index(drop=True)
        else:
            self.grouped_df = pd.DataFrame(columns=self.full_grouped_df.columns)

        self.current_page = 1
        self.paginate_and_render()

    def paginate_and_render(self):
        self.header_grid.clear_widgets()
        self.data_grid.clear_widgets()
        if self.grouped_df.empty:
            self.lbl_page_status.text = "0 of 0"
            return

        total_rows = len(self.grouped_df)
        self.rows_per_page = 25
        self.total_pages = max(1, (total_rows + self.rows_per_page - 1) // self.rows_per_page)
        
        if self.current_page > self.total_pages: self.current_page = self.total_pages
        if self.current_page < 1: self.current_page = 1

        self.lbl_page_status.text = f"{self.current_page} of {self.total_pages}"

        start_i = (self.current_page - 1) * self.rows_per_page
        end_i = start_i + self.rows_per_page
        page_slice = self.grouped_df.iloc[start_i:end_i].copy().reset_index(drop=True)

        col_widths = {}
        for col_name in self.display_columns:
            if col_name == "العدد_التكرار":
                col_widths[col_name] = dp(90)
            elif col_name == "التفاصيل":
                col_widths[col_name] = dp(90)
            else:
                col_widths[col_name] = dp(120)

        tot_w = sum(col_widths.values())
        self.header_grid.width = self.data_grid.width = tot_w
        self.data_grid.cols = len(self.display_columns)

        render_order = list(reversed(self.display_columns))

        for col_name in render_order:
            lbl_h = CustomGridCell(
                bg_color=HEADER_BG,
                line_color=get_color_from_hex('#475569'),
                text=reshape_text_func(col_name),
                bold=True,
                size_hint=(None, None),
                size=(col_widths[col_name], dp(42)),
                color=[1, 1, 1, 1],
                halign='center',
                valign='middle'
            )
            self.header_grid.add_widget(lbl_h)

        num_rows = len(page_slice)
        cell_height = dp(34)

        merge_blocks = {c: [] for c in self.grouping_columns}
        
        for c_idx, col_name in enumerate(self.grouping_columns):
            r = 0
            while r < num_rows:
                v = page_slice.at[r, col_name]
                end_r = r
                while end_r + 1 < num_rows:
                    if page_slice.at[end_r + 1, col_name] == v:
                        ancestors_match = True
                        for prev_c in range(c_idx):
                            p_col = self.grouping_columns[prev_c]
                            if page_slice.at[end_r + 1, p_col] != page_slice.at[r, p_col]:
                                ancestors_match = False
                                break
                        if ancestors_match:
                            end_r += 1
                        else:
                            break
                    else:
                        break
                merge_blocks[col_name].append((r, end_r, v))
                r = end_r + 1

        for r_idx in range(num_rows):
            row_data = page_slice.iloc[r_idx]
            
            for col_name in render_order:
                w = col_widths[col_name]

                if col_name == "التفاصيل":
                    btn_detail = Button(
                        text=reshape_text_func("التفاصيل"),
                        font_name=FONT_NAME_TO_USE,
                        size_hint=(None, None),
                        size=(w, cell_height),
                        background_normal='',
                        background_color=DETAIL_BTN_COLOR,
                        color=[1, 1, 1, 1],
                        font_size='11sp',
                        bold=True
                    )
                    btn_detail.bind(on_release=lambda btn, r_snap=row_data.to_dict(): self.open_raw_records_screen(r_snap))
                    self.data_grid.add_widget(btn_detail)

                elif col_name == "العدد_التكرار":
                    val_str = str(row_data['العدد_التكرار'])
                    cell = CustomGridCell(
                        bg_color=NORMAL_ROW_COLOR1,
                        has_top=True,
                        has_bottom=True,
                        line_color=GRID_LINE_COLOR,
                        text=val_str,
                        bold=False,
                        size_hint=(None, None),
                        size=(w, cell_height),
                        color=[0.1, 0.15, 0.2, 1],
                        halign='center',
                        valign='middle'
                    )
                    self.data_grid.add_widget(cell)

                else:
                    target_block = None
                    for b_start, b_end, b_val in merge_blocks[col_name]:
                        if b_start <= r_idx <= b_end:
                            target_block = (b_start, b_end, b_val)
                            break
                    
                    b_start, b_end, b_val = target_block
                    
                    has_t = (r_idx == b_start)
                    has_b = (r_idx == b_end)
                    
                    mid_r = (b_start + b_end) // 2
                    if r_idx == mid_r:
                        display_text = reshape_text_func(str(b_val))
                    else:
                        display_text = ""

                    cell = CustomGridCell(
                        bg_color=NORMAL_ROW_COLOR1,
                        has_top=has_t,
                        has_bottom=has_b,
                        line_color=GRID_LINE_COLOR,
                        text=display_text,
                        bold=False,
                        size_hint=(None, None),
                        size=(w, cell_height),
                        color=[0.1, 0.15, 0.2, 1],
                        halign='center',
                        valign='middle'
                    )
                    self.data_grid.add_widget(cell)

    def open_raw_records_screen(self, row_dict):
        app = App.get_running_app()
        app.show_loading_popup("جاري جلب السجلات التفصيلية المطابقة...")

        def fetch_details():
            try:
                conn = sqlite3.connect(DB_FILE_PATH)
                c = conn.cursor()
                prefix = "".join(ch if ch.isalnum() else "_" for ch in self.current_group_name)
                c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != 'system_groups' AND name != 'custom_reports_registry';")
                all_tables = [t[0] for t in c.fetchall()]
                matching = [t for t in all_tables if t.startswith(prefix + "__") or t == prefix]

                where_clauses = []
                params = []
                for col in self.grouping_columns:
                    val = str(row_dict.get(col, ''))
                    if val != '-':
                        where_clauses.append(f"CAST([{col}] AS TEXT) = ?")
                        params.append(val)

                where_sql = f" WHERE {' AND '.join(where_clauses)}" if where_clauses else ""

                dfs = []
                for tbl in matching:
                    try:
                        df_t = pd.read_sql_query(f"SELECT * FROM [{tbl}]{where_sql}", conn, params=params)
                        if not df_t.empty: dfs.append(df_t)
                    except: pass
                conn.close()

                matched_records = pd.concat(dfs, ignore_index=True) if dfs else pd.DataFrame()

                disp_cols = [c for c in self.detail_columns if c in matched_records.columns]
                if not disp_cols:
                    clean_cols = [c for c in matched_records.columns if c not in INTERNAL_SYSTEM_COLUMNS]
                    disp_cols = clean_cols[:8] if clean_cols else list(matched_records.columns[:8])

                def show_on_ui():
                    app.dismiss_loading_popup()
                    app.raw_records_screen.load_data(matched_records, disp_cols)
                    app.switch_to_screen("raw_records")

                Clock.schedule_once(lambda dt: show_on_ui())
            except Exception as e:
                log_error(e)
                Clock.schedule_once(lambda dt: app.dismiss_loading_popup())
                Clock.schedule_once(lambda dt: app.show_success_toast("تعذر جلب تفاصيل السجلات الخام!"))

        threading.Thread(target=fetch_details, daemon=True).start()

    def go_to_page(self, page_number):
        if 1 <= page_number <= self.total_pages:
            self.current_page = page_number
            self.paginate_and_render()

    def export_grouped_to_excel(self, inst):
        if self.grouped_df.empty:
            App.get_running_app().show_success_toast("لا توجد بيانات متاحة للتصدير!")
            return

        App.get_running_app().show_loading_popup("جاري تصدير الجدول وتطبيق الدمج الهرمي...")

        def export_task():
            try:
                wb = openpyxl.Workbook()
                ws = wb.active
                ws.title = "Grouped Pivot"
                ws.sheet_view.rightToLeft = True

                headers = list(self.grouping_columns) + ['العدد_التكرار']
                ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=len(headers))
                title_c = ws.cell(row=1, column=1, value=f"تقرير التحليل الهرمي المجمع - {self.active_report_title}")
                title_c.font = Font(name='Arial', size=14, bold=True, color="FFFFFF")
                title_c.fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
                title_c.alignment = Alignment(horizontal="center", vertical="center")
                ws.row_dimensions[1].height = 35

                header_fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
                header_font = Font(name='Arial', size=11, bold=True, color="FFFFFF")
                thin_border = Border(
                    left=Side(style='thin', color='CBD5E1'),
                    right=Side(style='thin', color='CBD5E1'),
                    top=Side(style='thin', color='CBD5E1'),
                    bottom=Side(style='thin', color='CBD5E1')
                )

                for c_idx, h in enumerate(headers, 1):
                    c = ws.cell(row=2, column=c_idx, value=h)
                    c.font = header_font
                    c.fill = header_fill
                    c.border = thin_border
                    c.alignment = Alignment(horizontal="center", vertical="center")

                cur_r = 3
                for _, row_data in self.grouped_df.iterrows():
                    for c_idx, h in enumerate(headers, 1):
                        val = row_data[h] if pd.notna(row_data[h]) else "-"
                        cell = ws.cell(row=cur_r, column=c_idx, value=val)
                        cell.border = thin_border
                        cell.alignment = Alignment(horizontal="center", vertical="center")
                    cur_r += 1

                max_r = cur_r - 1
                if max_r >= 3:
                    for c_idx in range(1, len(self.grouping_columns) + 1):
                        s_r = 3
                        while s_r <= max_r:
                            val_match = ws.cell(row=s_r, column=c_idx).value
                            e_r = s_r
                            while e_r + 1 <= max_r:
                                if ws.cell(row=e_r + 1, column=c_idx).value == val_match:
                                    ancestors_match = True
                                    for prev_c in range(1, c_idx):
                                        if ws.cell(row=e_r + 1, column=prev_c).value != ws.cell(row=s_r, column=prev_c).value:
                                            ancestors_match = False
                                            break
                                    if ancestors_match: e_r += 1
                                    else: break
                                else: break
                            if e_r > s_r:
                                ws.merge_cells(start_row=s_r, start_column=c_idx, end_row=e_r, end_column=c_idx)
                                ws.cell(row=s_r, column=c_idx).alignment = Alignment(horizontal="center", vertical="center")
                            s_r = e_r + 1

                timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
                out_path = os.path.join(DEFAULT_EXCEL_DIR, f"Pivot_Analysis_{timestamp}.xlsx")
                wb.save(out_path)

                Clock.schedule_once(lambda dt: App.get_running_app().dismiss_loading_popup())
                Clock.schedule_once(lambda dt: App.get_running_app().show_success_toast("تم تصدير ملف التحليل الهرمي بنجاح!"))
            except Exception as e:
                log_error(e)
                Clock.schedule_once(lambda dt: App.get_running_app().dismiss_loading_popup())
                Clock.schedule_once(lambda dt: App.get_running_app().show_success_toast("فشل أثناء تصدير ملف Excel!"))

        threading.Thread(target=export_task, daemon=True).start()

# ==============================================================================
# التطبيق الرئيسي (MakhatefatApp - Central Screen Manager)
# ==============================================================================
class MakhatefatApp(App):
    def build(self):
        self.title = reshape_text_func("نظام إدارة مذكرات المراجعة الجمركية الآلية")
        Window.clearcolor = get_color_from_hex('#F8FAFC')
        self.init_database_tables()

        self.main_container = BoxLayout(orientation='vertical', spacing=0)

        self.top_nav_bar = BoxLayout(size_hint_y=None, height=dp(48), spacing=dp(2), padding=dp(3))
        with self.top_nav_bar.canvas.before:
            Color(0.08, 0.12, 0.16, 1)
            self.nav_bg = Rectangle(pos=self.top_nav_bar.pos, size=self.top_nav_bar.size)
        self.top_nav_bar.bind(pos=lambda s, v: setattr(self.nav_bg, 'pos', s.pos), size=lambda s, v: setattr(self.nav_bg, 'size', s.size))

        self.btn_nav_migration = Button(text=reshape_text_func("شاشة الترحيل"), font_name=FONT_NAME_TO_USE, background_normal='', background_color=PRIMARY_COLOR)
        self.btn_nav_settings = Button(text=reshape_text_func("شاشة الإعدادات"), font_name=FONT_NAME_TO_USE, background_normal='', background_color=PRIMARY_COLOR)
        self.btn_nav_analytics = Button(text=reshape_text_func("شاشة التحليل"), font_name=FONT_NAME_TO_USE, background_normal='', background_color=DETAIL_BTN_COLOR)

        self.btn_nav_migration.bind(on_release=lambda x: self.switch_to_screen("migration"))
        self.btn_nav_settings.bind(on_release=lambda x: self.switch_to_screen("settings"))
        self.btn_nav_analytics.bind(on_release=lambda x: self.switch_to_screen("analytics"))

        self.top_nav_bar.add_widget(self.btn_nav_migration)
        self.top_nav_bar.add_widget(self.btn_nav_settings)
        self.top_nav_bar.add_widget(self.btn_nav_analytics)
        self.main_container.add_widget(self.top_nav_bar)

        self.sm = ScreenManager(transition=FadeTransition(duration=0.15))
        self.migration_screen = MigrationScreen(name="migration")
        self.settings_screen = SettingsScreen(name="settings")
        self.analytics_screen = AnalyticsScreen(name="analytics")
        self.raw_records_screen = RawRecordsScreen(name="raw_records")

        self.sm.add_widget(self.migration_screen)
        self.sm.add_widget(self.settings_screen)
        self.sm.add_widget(self.analytics_screen)
        self.sm.add_widget(self.raw_records_screen)
        self.main_container.add_widget(self.sm)

        self.sm.current = "analytics"

        return self.main_container

    def switch_to_screen(self, screen_name):
        self.sm.current = screen_name
        if screen_name == "raw_records":
            self.top_nav_bar.height = 0
            self.top_nav_bar.opacity = 0
        else:
            self.top_nav_bar.height = dp(48)
            self.top_nav_bar.opacity = 1

        self.btn_nav_migration.background_color = DETAIL_BTN_COLOR if screen_name == "migration" else PRIMARY_COLOR
        self.btn_nav_settings.background_color = DETAIL_BTN_COLOR if screen_name == "settings" else PRIMARY_COLOR
        self.btn_nav_analytics.background_color = DETAIL_BTN_COLOR if screen_name == "analytics" else PRIMARY_COLOR

    def init_database_tables(self):
        try:
            conn = sqlite3.connect(DB_FILE_PATH)
            cursor = conn.cursor()
            cursor.execute('''CREATE TABLE IF NOT EXISTS system_groups (group_name TEXT PRIMARY KEY, is_locked INTEGER DEFAULT 0)''')
            cursor.execute("INSERT OR IGNORE INTO system_groups (group_name, is_locked) VALUES ('المجموعة الأولى', 0)")
            cursor.execute("INSERT OR IGNORE INTO system_groups (group_name, is_locked) VALUES ('المجموعة الثانية', 0)")
            cursor.execute('''CREATE TABLE IF NOT EXISTS custom_reports_registry (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                report_title TEXT,
                table_name TEXT UNIQUE,
                group_name TEXT,
                grouping_cols TEXT,
                created_at TEXT,
                record_count INTEGER
            )''')
            conn.commit(); conn.close()
        except Exception as e: log_error(e)

    def show_loading_popup(self, message):
        content = BoxLayout(orientation='vertical', padding=dp(20), spacing=dp(15))
        self.loading_label = Label(text=reshape_text_func(message), font_name=FONT_NAME_TO_USE, bold=True, color=[1,1,1,1])
        content.add_widget(self.loading_label)
        self.loading_progress = ProgressBar(max=100, value=0, size_hint_x=1, size_hint_y=None, height=dp(20))
        content.add_widget(self.loading_progress)
        self.loading_pop = Popup(title='', content=content, size_hint=(0.8, 0.3), background_color=[0.1, 0.1, 0.1, 0.95], background='', auto_dismiss=False)
        self.loading_pop.open()

    def update_loading_progress(self, percent, message=None):
        if hasattr(self, 'loading_progress'): self.loading_progress.value = percent
        if message and hasattr(self, 'loading_label'): self.loading_label.text = reshape_text_func(message)

    def dismiss_loading_popup(self):
        if hasattr(self, 'loading_pop') and self.loading_pop:
            try: self.loading_pop.dismiss()
            except: pass

    def show_success_toast(self, message):
        content = BoxLayout(orientation='vertical', padding=dp(15), spacing=dp(10))
        content.add_widget(Label(text=reshape_text_func(message), font_name=FONT_NAME_TO_USE, bold=True, color=[1,1,1,1], halign='center', valign='middle'))
        pop = Popup(title='', content=content, size_hint=(0.7, 0.25), background_color=[0.1, 0.1, 0.1, 0.9], background='')
        Clock.schedule_once(lambda dt: pop.dismiss(), 2.0)
        pop.open()

if __name__ == '__main__':
    MakhatefatApp().run()
 