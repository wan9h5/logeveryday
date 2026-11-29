import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import Color from '@tiptap/extension-color'
import Highlight from '@tiptap/extension-highlight'
import TextStyle from '@tiptap/extension-text-style'
import Link from '@tiptap/extension-link'
import { ColumnTheme, JournalFontSize } from './editorStyle'
import { HeadingPrefix } from './HeadingPrefix'
import { ParagraphTime } from './ParagraphTime'

export const journalDocumentExtensions = [
  StarterKit, Underline, TextStyle, Color, JournalFontSize, ColumnTheme, ParagraphTime, HeadingPrefix,
  Highlight.configure({ multicolor: true }),
  Link.configure({ openOnClick: false }),
]
