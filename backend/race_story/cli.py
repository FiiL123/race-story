import argparse
import sys
from pathlib import Path

from race_story.importer import load_event, validate_event
from race_story.recap import write_event_bundle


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
        for event_id in event_ids:
            event = load_event(event_id)
            if args.command == "validate":
                notes = validate_event(event)
                print(f"{event.race.label}: {len(event.entries)} entries, {sum(map(len, event.laps.values()))} laps")
                for note in notes:
                    print(note)
            else:
                print(write_event_bundle(event, args.out))
    except (OSError, ValueError, KeyError) as error:
        print(error, file=sys.stderr)
        raise SystemExit(1) from error
