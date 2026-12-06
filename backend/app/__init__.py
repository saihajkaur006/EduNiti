"""EduNiti backend: career, college and scholarship guidance for Indian students."""
import os
import sys

# Windows Smart App Control can block SQLAlchemy's optional compiled speed-ups
# ("DLL load failed ... Application Control policy"). The pure-Python version
# behaves the same, so use it on Windows. Must run before SQLAlchemy is imported.
if sys.platform == "win32":
    os.environ.setdefault("DISABLE_SQLALCHEMY_CEXT_RUNTIME", "1")
