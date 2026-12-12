# ==================================
# الملف: import.py (بديل عن app_module.py)
# ==================================

import os
import logging
import sqlite3
import re
import pandas as pd
import json
import xml.etree.ElementTree as ET
from openpyxl import load_workbook
import csv
import tempfile
from pathlib import Path
import warnings
from kivy.app import App
from kivy.uix.boxlayout import BoxLayout
from kivy.uix.button import Button
from kivy.uix.label import Label
from kivy.uix.textinput import TextInput
from kivy.uix.popup import Popup
from kivy.core.text import LabelBase
from bidi.algorithm import get_display
import arabic_reshaper
from kivy.logger import Logger
from os import path
from kivy.core.clipboard import Clipboard
from kivy.properties import StringProperty, BooleanProperty, NumericProperty
from kivy.metrics import dp
from kivy.uix.scrollview import ScrollView
from kivy.uix.gridlayout import GridLayout
from kivy.lang import Builder
from kivy.uix.togglebutton import ToggleButton
from kivy.uix.spinner import Spinner
from kivy.uix.checkbox import CheckBox
from kivy.uix.progressbar import ProgressBar
from kivy.clock import Clock

warnings.filterwarnings("ignore", category=FutureWarning)

STORAGE_ROOT_PATH = '/storage/emulated/0/Sakher2027/2027'
os.makedirs(STORAGE_ROOT_PATH, exist_ok=True)

LOG_FILE_PATH = os.path.join(STORAGE_ROOT_PATH, 'import_errors.log')
logging.basicConfig(filename=LOG_FILE_PATH, level=logging.INFO,
                    format='%(asctime)s - %(levelname)s - %(message)s')

ARABIC_FONT_PATH = '/storage/emulated/0/BAS/Fonts/Amiri-1.001/Amiri-1.001/Amiri-Regular.ttf'

COLORS = {
    'background': (0.95, 0.95, 0.95, 1),
    'primary': (0.2, 0.6, 0.8, 1),
    'success': (0.2, 0.8, 0.4, 1),
    'warning': (1, 0.8, 0.2, 1),
    'error': (0.8, 0.2, 0.2, 1)
}

def register_arabic_font():
    if os.path.exists(ARABIC_FONT_PATH):
        try:
            LabelBase.register(name='ArabicFont', fn_regular=ARABIC_FONT_PATH)
            logging.info("تم تسجيل الخط العربي بنجاح")
            return True
        except Exception as e:
            logging.error(f"خطأ في تسجيل الخط: {e}")
            return False
    logging.warning(f"الخط غير موجود في المسار: {ARABIC_FONT_PATH}")
    return False

USE_CUSTOM_FONT = register_arabic_font()

def arabic_text(text):
    try:
        reshaped_text = arabic_reshaper.reshape(text)
        displayed_text = get_display(reshaped_text)
        return displayed_text
    except Exception as e:
        logging.error(f"خطأ في معالجة النص العربي: {e}")
        return text

database_path = os.path.join(STORAGE_ROOT_PATH, 'costoms.db')

def create_search_widget():
    return BoxLayout(orientation='vertical')
