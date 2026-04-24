"""
Vercel Python serverless entrypoint.
Mounts the Django WSGI application so all /api/* routes are handled by Django.
"""
import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
os.environ.setdefault("DJANGO_DEBUG", "False")

from config.wsgi import application as app  # noqa: E402
