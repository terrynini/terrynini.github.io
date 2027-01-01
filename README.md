# Cyber Space Theme


## ✨ Custom Features

This project includes some custom features to make content creation easier.

### Creating New Posts

To create a new blog post, you can use the `new-post` command:

```bash
npm run new-post "Your Post Title"
```

This command will automatically:

1.  Create a new `.mdx` file in `src/pages/posts/`.
2.  Create a corresponding folder for your images in `src/assets/`.
3.  The filename will be a "slug" generated from your post title, preserving case and using hyphens for spaces and special characters.

Add one or more topics to the new post's frontmatter. For example, use
`tags: ["CTF", "Flare-On", "Reverse Engineering"]`. Each topic links to the
Archive. The post appears once under All and once under each matching topic.
Existing `category` values and links to the old topic names still work.

### Writing a note

Run `npm run new-note` for an untitled note or `npm run new-note -- "Your note title"` from the project root. The title field is optional. The command
creates `src/notes/<timestamp>.md`. Keep the filename stable so links to the
note keep working even when you change the title or publication date.

1. Write Markdown below the second `---` line. For a photo, put the file in
   `src/notes/images/` and use `![Descriptive alt text](./images/photo.jpg)`.
2. To link a reply, set `replyTo` to the other note's filename without the
   `.md` extension. The two notes link to each other.
3. Preview at `/notes/` with `npm run dev`. Dates display in Taiwan time.
4. Check `publishDate` and change `draft: true` to `draft: false` when ready.
   The production build skips drafts. Files committed to a public repository
   are still readable in its source.

Only posts have tags. The Notes timeline shows 20
notes per page. The Comments link opens `/notes/<timestamp>/#comments`.
Each published note has its own Giscus thread in GitHub Discussions. Readers
sign in with GitHub to comment. Keep the note URL stable to retain the thread.
After a published note receives a count from Giscus, the same browser can show that count on the list for up to one hour. Missing counts stay blank.
Drafts show a local message without loading Giscus.

### AugmentedImage Component

The `<AugmentedImage />` component simplifies adding images to your posts. Instead of manually importing each image, you can place them in the post's asset folder and reference them directly.

**Example:**

To use an image named `my-image.png` that you've placed in `src/assets/your-post-title/`, you would add the following to your `.mdx` file:

```astro
<AugmentedImage src="./my-image.png" alt="A description of the image" />
```

But it has been integrated into mdx, so you can
```astro
<Image src="./my-image.png" alt="A description of the image" />
```

The component will automatically find and display the image, and it's fully compatible with Astro's asset optimization.
