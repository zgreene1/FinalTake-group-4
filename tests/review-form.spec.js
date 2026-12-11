
const { test, expect } = require("@playwright/test");

const PAGE_URL =
  "http://127.0.0.1:5500/frontend/pages/review-form-demo.html?id=1";

async function selectStars(page, value) {
  await page.getByRole("button", {
    name: `${value} out of 5 stars`
  }).click();
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/media/1", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "1",
        title: "The Dark Knight",
        type: "movie"
      })
    });
  });

  await page.goto(PAGE_URL);
});

test("Review form displays required fields", async ({ page }) => {
  await expect(page.locator("#review-form")).toBeVisible();
  await expect(page.locator("#rating-container .rating-star"))
    .toHaveCount(5);
  await expect(page.locator("#rating-container .rating-half"))
    .toHaveCount(10);
  await expect(page.locator("#review-text")).toBeVisible();
  await expect(page.getByRole("button", {
    name: "Submit Review"
  })).toBeVisible();
});

test("Heading shows the title of the media being reviewed", async ({ page }) => {
  await expect(page.locator("#review-heading"))
    .toHaveText("Write a Review — The Dark Knight");
});

test("Heading stays generic when the media title cannot load", async ({ page }) => {
  await page.unroute("**/api/media/1");
  await page.route("**/api/media/1", async (route) => {
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ error: "Unable to load media item." })
    });
  });

  await page.goto(PAGE_URL);

  await expect(page.locator("#review-heading"))
    .toHaveText("Write a Review");
});

test("Selecting a half star updates the selected rating", async ({ page }) => {
  await selectStars(page, 4.5);

  await expect(page.locator("#rating-container .rating-value"))
    .toHaveText("Selected rating: 4.5 / 5");
  await expect(page.locator("#review-rating")).toHaveValue("4.5");
});

test("Character counter updates while typing", async ({ page }) => {
  await page.locator("#review-text").fill("Great movie!");

  await expect(page.locator("#review-count"))
    .toHaveText("12 / 5000 characters");
});

test("Review cannot be submitted without a rating", async ({ page }) => {
  let postRequests = 0;

  await page.route("**/api/reviews", async (route) => {
    if (route.request().method() === "POST") {
      postRequests += 1;
    }

    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ review: { id: 1 } })
    });
  });

  await page.locator("#review-text").fill("I like the movie.");

  await page.getByRole("button", {
    name: "Submit Review"
  }).click();

  await expect(page.locator("#review-message"))
    .toHaveText("Select a rating from 0.5 to 5 stars.");
  expect(postRequests).toBe(0);
});

test("Successful review submission redirects to the posted review", async ({ page }) => {
  let submittedData = null;

  await page.route("**/api/reviews", async (route) => {
    if (route.request().method() === "POST") {
      submittedData = route.request().postDataJSON();

      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          review: {
            id: 7,
            ...submittedData
          }
        })
      });
    } else {
      await route.continue();
    }
  });

  await selectStars(page, 4.5);
  await page.locator("#review-text").fill("I like the movie.");

  await page.getByRole("button", {
    name: "Submit Review"
  }).click();

  await expect(page).toHaveURL(
    /\/frontend\/pages\/media-details\.html\?id=1&posted=7$/
  );

  expect(submittedData).toEqual({
    media_id: "1",
    rating: 4.5,
    text: "I like the movie."
  });
});

test("Unauthenticated review submission shows login message", async ({ page }) => {
  await page.route("**/api/reviews", async (route) => {
    await route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        error: "Authentication required."
      })
    });
  });

  await selectStars(page, 4);
  await page.locator("#review-text").fill("Test review");

  await page.getByRole("button", {
    name: "Submit Review"
  }).click();

  await expect(page.locator("#review-message"))
    .toHaveText("Please log in before submitting a review.");
});

test("Backend validation error is displayed", async ({ page }) => {
  await page.route("**/api/reviews", async (route) => {
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({
        error: "Invalid review data"
      })
    });
  });

  await selectStars(page, 2.5);
  await page.locator("#review-text").fill("Test review");

  await page.getByRole("button", {
    name: "Submit Review"
  }).click();

  await expect(page.locator("#review-message"))
    .toHaveText("Invalid review data");
});

test("Empty review cannot be submitted", async ({ page }) => {
  await selectStars(page, 3);
  await page.locator("#review-text").fill("");

  await page.getByRole("button", {
    name: "Submit Review"
  }).click();

  await expect(page.locator("#review-text"))
    .toHaveJSProperty("validity.valueMissing", true);
});
