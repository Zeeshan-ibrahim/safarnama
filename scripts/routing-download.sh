#!/usr/bin/env bash
# Downloads the latest Pakistan map file for the local routing engine and checks it.
# Map data © OpenStreetMap contributors (ODbL), packaged by Geofabrik.
set -euo pipefail

cd "$(dirname "$0")/.."
dir=.routing
mkdir -p "$dir"

latest=https://download.geofabrik.de/asia/pakistan-latest.osm.pbf
# Resolves to a dated file, so the map's date is known.
url=$(curl -fsSIL -o /dev/null -w '%{url_effective}' "$latest")
file=$(basename "$url")
if [[ ! $file =~ ^pakistan-([0-9]{2})([0-9]{2})([0-9]{2})\.osm\.pbf$ ]]; then
  echo "unexpected map file name: $file" >&2
  exit 1
fi
date="20${BASH_REMATCH[1]}-${BASH_REMATCH[2]}-${BASH_REMATCH[3]}"

if [[ -f $dir/pakistan.osm.pbf ]] && grep -qx "ROUTING_MAP_DATE=$date" "$dir/map.env" 2>/dev/null; then
  echo "already have the latest map (data from $date)"
  exit 0
fi

echo "downloading $file"
expected=$(curl -fsSL "$url.md5" | awk '{print $1}')
curl -fsSL -o "$dir/$file.part" "$url"
actual=$(openssl md5 -r "$dir/$file.part" | awk '{print $1}')
if [[ -z $expected || $actual != "$expected" ]]; then
  rm -f "$dir/$file.part"
  echo "checksum mismatch: the download was removed" >&2
  exit 1
fi

mv "$dir/$file.part" "$dir/pakistan.osm.pbf"
printf 'ROUTING_MAP_DATE=%s\nROUTING_MAP_MD5=%s\n' "$date" "$actual" > "$dir/map.env"
echo "ready: $file (map data from $date)"
