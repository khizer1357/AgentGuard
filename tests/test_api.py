import requests

def test_api_status():
    response = requests.get(
        "https://jsonplaceholder.typicode.com/posts/1",
        timeout=10
    )
    assert response.status_code == 200


def test_api_data():
    response = requests.get(
        "https://jsonplaceholder.typicode.com/posts/1",
        timeout=10
    )
    data = response.json()

    assert data["id"] == 1
    assert "title" in data
    assert "body" in data
    

def test_invalid_post():
    response = requests.get(
        "https://jsonplaceholder.typicode.com/posts/99999",
        timeout=10
    )

    assert response.status_code == 404

def test_api_latency():
    response = requests.get(
        "https://jsonplaceholder.typicode.com/posts/1",
        timeout=10
    )

    latency = response.elapsed.total_seconds()

    assert latency < 2
    