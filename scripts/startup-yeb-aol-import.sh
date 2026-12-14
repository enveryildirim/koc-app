#!/bin/sh
set -eu

data_dir=$1
checksum=${YEB_AOL_STARTUP_SHA256:-}
url=${YEB_AOL_STARTUP_URL:-}
pending="$data_dir/yeb-aol-startup.tar.gz"

if [ -z "$url" ] && [ ! -f "$pending" ]; then
    exit 0
fi

package_hash() {
    actual=$(openssl dgst -sha256 -r "$1") || return 1
    printf '%s\n' "${actual%% *}"
}

umask 077
reports="$data_dir/yeb-aol-import-reports"
for report in "$reports"/*.json; do
    [ -f "$report" ] || continue
    if [ -f "$pending" ] && digest=$(package_hash "$pending") && [ -f "$reports/$digest.json" ]; then
        rm -f "$pending"
    fi
    printf '%s\n' 'YEB AOL aktarımı daha önce tamamlandı.'
    exit 0
done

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

digest=$(package_hash "$archive")
if [ -n "$checksum" ] && [ "$checksum" != "$digest" ]; then
    printf '%s\n' 'YEB AOL aktarım paketinin SHA-256 değeri uyuşmuyor.' >&2
    exit 1
fi

mkdir "$work/input"
input_archive=$archive
if [ -n "${YEB_AOL_STARTUP_KEY:-}" ]; then
    input_archive="$work/decrypted.tar.gz"
    node scripts/yeb-aol-package.mjs decrypt "$archive" "$input_archive"
fi
tar -xzf "$input_archive" --no-same-owner --no-same-permissions -C "$work/input"
node scripts/import-yeb-aol-history.cjs --input "$work/input" --apply > "$work/report.json"
mv "$work/report.json" "$reports/$digest.json"
if [ "$archive" = "$pending" ]; then
    rm -f "$pending"
fi
printf '%s\n' 'YEB AOL aktarımı tamamlandı.'
