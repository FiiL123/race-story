import argparse
import sqlite3
import sys
from pathlib import Path

from race_story.catalog import CATALOG_NAME, build_catalog, read_catalog
from race_story.importer import load_event, validate_event


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare an offline race recap")
    commands = parser.add_subparsers(dest="command", required=True)
    for command in ("validate", "build"):
        subparser = commands.add_parser(command)
        subparser.add_argument("--event", help="Build or validate only this race ID")
        if command == "build":
            subparser.add_argument("--out", type=Path, default=Path("build/data"))
    args = parser.parse_args()
    try:
        event_ids = [args.event] if args.event else [
            path.parent.name for path in sorted(Path("data").glob("*/manifest.json"))
        ]
        if not event_ids:
            raise ValueError("No race manifests found in data")
        if args.command == "validate":
            for event_id in event_ids:
                event = load_event(event_id)
                notes = validate_event(event)
                print(f"{event.race.label}: {len(event.entries)} entries, {sum(map(len, event.laps.values()))} laps")
                for note in notes:
                    print(note)
        else:
            target = args.out / CATALOG_NAME
            previous, _ = read_catalog(target) if args.event and target.is_file() else ({}, {})
            previous.update((event_id, load_event(event_id)) for event_id in event_ids)
            print(build_catalog(args.out, (previous[event_id] for event_id in sorted(previous))))
    except (OSError, ValueError, KeyError, sqlite3.Error) as error:
        print(error, file=sys.stderr)
        raise SystemExit(1) from error
