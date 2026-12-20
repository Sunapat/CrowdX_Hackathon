"""Compare observed crossings with manual reference counts for the same clip."""

import argparse
import json


def metrics(reference, observed):
    if any(type(x) is not int or x < 0 for x in (reference, observed)):
        raise ValueError("Counts must be nonnegative integers")
    error = abs(observed - reference)
    return {
        "reference": reference,
        "observed": observed,
        "absolute_error": error,
        "percentage_error": error / reference * 100 if reference else None,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ["manual-entries", "manual-exits", "ai-entries", "ai-exits"]:
        parser.add_argument("--" + field, type=int, required=True)
    args = parser.parse_args()
    try:
        result = {
            "entries": metrics(args.manual_entries, args.ai_entries),
            "exits": metrics(args.manual_exits, args.ai_exits),
        }
    except ValueError as error:
        parser.error(str(error))
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
