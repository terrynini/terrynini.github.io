# Cyber Space Theme


## NiNi Studio

Use Node.js 22 or 24 and npm. Run `npm ci` once from this folder, then
`npm run editor`. Open [NiNi Studio](http://127.0.0.1:4331/) in your browser.
The editor listens on the loopback interface. Set `STUDIO_PORT` before starting
to change the editor port.

The editor starts alongside a second local server for saved pages. The editor
is available first while Astro starts. Use **Open site** to open a saved article
or note in a separate tab. When editing a draft, the button opens the homepage.
The local site uses [port 4321](http://127.0.0.1:4321/) by default and updates
after saving. The terminal and button use the actual port if Astro selects
another one. Set `STUDIO_SITE_PORT` to change the preferred site port.

**Open site** excludes drafts. Use **Preview** to see drafts and unsaved
edits in Studio. This local site uses the Astro development server, so
`npm run build` is still the final static build check. Press Ctrl+C once to
stop all servers started by Studio. To run just the editor and its built-in
preview, use `npm run editor -- --editor-only`.

- Select **About** in the library to edit the profile, research, jobs, talks,
  honors, certificates and education. Expand an entry to edit it. The arrows
  change the display order. New entries go first. In Research and CTF & honors
  you can select a group or create one. Use `**bold**` and `~~strike~~` in
  entry labels or results. **Preview** opens at the selected section.
- About changes are kept in the browser until **Save** (Ctrl+S) updates
  `src/config/about.json`. **Review changes** and **History** work here too.
  The profile is specific to About. Article cards keep their own author
  settings. Education supplies the Chinese text and aliases for site search.
  Enter image URLs or choose **Upload image**. Saving copies referenced
  uploads to `public/images/about/`. Removing an entry keeps its image file.
- Use **+ Note** for Markdown and **+ Post** for MDX. The title of a note
  is optional. Select **Source** to edit the body directly. The fields in
  **Properties** control the frontmatter. Dates are shown in Taiwan time.
- Use **Visual** for normal formatting. Code blocks have a language field.
  Press Ctrl+Enter to leave a code block. Custom MDX and HTML are kept as
  editable source blocks. Use **Preview** to see them in the Astro layout.
  Preview runs the site's code in a separate local copy. Only preview
  trusted MDX, since imports and JavaScript expressions can run there.
- In a post's **Visual** editor, select text within one body paragraph and
  click **Side note** (Ctrl+Alt+M). Type an annotation and click **Add note**.
  Click the underlined text to edit or remove the note. Removing it keeps the
  selected text. Ctrl+Enter confirms the dialog and Escape cancels it.
  Save the post to write your changes to disk.
- Studio uses the existing `PersistentHudNote` MDX component. A side note
  stays visible in the left margin at widths of 1650 px and up, or below its
  paragraph on narrower screens. Check it in **Preview**. Regular Markdown
  Notes, code blocks and custom source blocks do not offer this action.
- Paste a screenshot, drop a file, or click **Upload files** (128 MB per
  file). Select an inserted image to edit its alt text. **Browse files**
  lists local uploads, files in the current image directory and shared
  downloads. The usage counts check saved Markdown references.
- Unfinished edits are automatically kept in this browser. Use **Save** or
  Ctrl+S to write the file to disk. The diff button shows the destination
  and changes. **History** loads a backup into the editor for review.
- Notes start as drafts. **Ready for build** and **Save** include a note
  in the next build. Note images are saved under `src/notes/images/` to
  support Astro's content loader. The Markdown files and images are visible
  in a public repository if you commit them, including drafts.
- New posts stay in `.nini-studio/drafts/` until you choose **Add to blog**
  and confirm the diff. Existing URLs stay unchanged when titles change.
  Downloads go into `public/files/` when referenced by a build-ready document.
  Public files stay public until removed. Nothing is pushed to GitHub by Studio.
- The ignored `.nini-studio/` folder holds local post drafts, staged uploads,
  backups and a temporary preview. Copy it separately when changing computers
  if you need those files. Save in the browser before moving. Run
  `npm run test:editor` for the file and Markdown regression checks.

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
