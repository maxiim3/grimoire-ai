# Named Fields `{{name}}` instead of Raycast `{cursor}`

The source prompts used Raycast snippet placeholders (`{cursor}`, in 17 of 50), but Raycast does not expand placeholders in text pasted by an extension. We use named **Fields** written `{{name}}`: a **Prompt** with Fields opens a form (one text area per Field, all required) before pasting; a Prompt without Fields pastes directly. Each `{cursor}` was renamed by hand into a meaningful Field during import. Changing this syntax later means rewriting every prompt file.
