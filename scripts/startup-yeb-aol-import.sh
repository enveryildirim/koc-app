#!/bin/sh
set -eu

data_dir=$1
checksum=${YEB_AOL_STARTUP_SHA256:-}
url=${YEB_AOL_STARTUP_URL:-}
pending="$data_dir/yeb-aol-startup.tar.gz"

if [ -z "$checksum" ] && [ -z "$url" ]; then
    exit 0
fi

case "$checksum" in
    *[!0123456789abcdef]*)
        printf '%s\n' 'YEB AOL aktarımı için geçerli SHA-256 gerekli.' >&2
        exit 1
        ;;
esac
if [ "${#checksum}" -ne 64 ]; then
    printf '%s\n' 'YEB AOL aktarımı için geçerli SHA-256 gerekli.' >&2
    exit 1
fi

matches_package() {
    actual=$(openssl dgst -sha256 -r "$1")
    [ "${actual%% *}" = "$checksum" ]
}

umask 077
reports="$data_dir/yeb-aol-import-reports"
report="$reports/$checksum.json"
if [ -f "$report" ]; then
    if [ -f "$pending" ] && matches_package "$pending"; then
        rm -f "$pending"
    fi
    exit 0
fi

mkdir -p "$reports"
work=$(mktemp -d "$data_dir/.yeb-aol-import.XXXXXX")
trap 'rm -rf "$work"' EXIT
trap 'exit 1' HUP INT TERM

archive=$pending
if [ ! -f "$pending" ]; then
    case "$url" in
        https://*) ;;
        *)
            printf '%s\n' 'YEB AOL aktarım paketi veya özel HTTPS bağlantısı gerekli.' >&2
            exit 1
            ;;
    esac
    archive="$work/package.tar.gz"
    curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
        --connect-timeout 15 --max-time 300 --output "$archive" --url "$url"
fi

if ! matches_package "$archive"; then
    printf '%s\n' 'YEB AOL aktarım paketinin SHA-256 değeri uyuşmuyor.' >&2
    exit 1
fi

mkdir "$work/input"
tar -xzf "$archive" --no-same-owner --no-same-permissions -C "$work/input"
node scripts/import-yeb-aol-history.cjs --input "$work/input" --apply > "$work/report.json"
mv "$work/report.json" "$report"
if [ "$archive" = "$pending" ]; then
    rm -f "$pending"
fi
printf '%s\n' 'YEB AOL aktarımı tamamlandı.'
