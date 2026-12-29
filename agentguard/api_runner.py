import requests


def run_api_test(
    url,
    expected_status,
    max_latency=2,
    expected_json=None,
    method="GET",
    payload=None
):
    try:
        response = requests.request(
            method.upper(),
            url,
            json=payload,
            timeout=10,
            allow_redirects=False
        )

        latency = response.elapsed.total_seconds()

        status_passed = (
            response.status_code == expected_status
        )

        latency_passed = latency <= max_latency

        json_passed = None

        if expected_json is not None:
            try:
                data = response.json()

                json_passed = (
                    isinstance(data, dict)
                    and all(
                        key in data and data[key] == value
                        for key, value in expected_json.items()
                    )
                )

            except ValueError:
                json_passed = False

        return {
            "url": url,
            "expected_status": expected_status,
            "actual_status": response.status_code,
            "latency": latency,
            "max_latency": max_latency,
            "status_passed": status_passed,
            "latency_passed": latency_passed,
            "expected_json": expected_json,
            "json_passed": json_passed,
            "passed": (
                status_passed
                and latency_passed
                and json_passed is not False
            )
        }

    except requests.RequestException as error:
        return {
            "url": url,
            "passed": False,
            "error": str(error)
        }