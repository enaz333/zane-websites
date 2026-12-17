"""Small disposable repositories for registry and export tests only."""

from pathlib import Path
import shutil


def copy_registry_fixture(source, target):
    # These tests inspect paths, check unrelated files for mutations and run Git.
    # Keep every path and all source/config intact. Give media distinct contents
    # without copying, compressing and archiving the full portfolio per test.
    media = {".avif", ".gif", ".jpeg", ".jpg", ".mp4", ".pdf", ".png", ".webp", ".woff2"}

    def copy_site_file(src, dst):
        path = Path(src)
        if path.suffix.lower() in media and path.is_file() and not path.is_symlink():
            Path(dst).write_bytes(path.relative_to(source).as_posix().encode())
            return dst
        return shutil.copy2(src, dst)

    shutil.copy(source / "projects.json", target)
    shutil.copytree(source / "sites", target / "sites", copy_function=copy_site_file)
    for name in ("templates", "workers"):
        shutil.copytree(source / name, target / name)
