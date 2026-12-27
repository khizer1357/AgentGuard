from playwright.sync_api import sync_playwright, expect

def test_page_title():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False)

        page = browser.new_page()
        page.set_content("<title>AgentGuard Demo</title>")

        assert page.title() == "AgentGuard Demo"

        browser.close()


def test_create_todo():
    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=False,
            slow_mo=500
        )

        page = browser.new_page()
        page.goto("https://demo.playwright.dev/todomvc/")

        todo_input = page.get_by_placeholder("What needs to be done?")

        todo_input.fill("Learn AgentGuard")
        todo_input.press("Enter")

        expect(page.get_by_text("Learn AgentGuard", exact=True)).to_be_visible()

        browser.close()