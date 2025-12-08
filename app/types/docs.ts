export interface Size {
    height: { magnitude: number; unit: string };
    width: { magnitude: number; unit: string };
}

export interface Color {
    color?: {
        rgbColor?: {
            red?: number;
            green?: number;
            blue?: number;
        };
    };
}

export interface OptionalColor {
    color?: Color;
}

export interface TextStyle {
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    strikethrough?: boolean;
    smallCaps?: boolean;
    backgroundColor?: Color;
    foregroundColor?: Color;
    fontSize?: {
        magnitude: number;
        unit: string;
    };
    weightedFontFamily?: {
        fontFamily: string;
        weight: number;
    };
}

export interface TextRun {
    content: string;
    textStyle?: TextStyle;
}

export interface InlineObjectElement {
    inlineObjectId: string;
    textStyle?: TextStyle;
}

export interface ParagraphElement {
    startIndex: number;
    endIndex: number;
    textRun?: TextRun;
    inlineObjectElement?: InlineObjectElement;
    richLink?: RichLink;
}

export interface ParagraphStyle {
    namedStyleType: "NORMAL_TEXT" | "HEADING_1" | "HEADING_2" | "HEADING_3" | "HEADING_4" | "HEADING_5" | "HEADING_6" | "TITLE" | "SUBTITLE";
    alignment?: "START" | "CENTER" | "END" | "JUSTIFIED";
    indentStart?: {
        magnitude: number;
        unit: string;
    };
    indentEnd?: {
        magnitude: number;
        unit: string;
    };
    indentFirstLine?: {
        magnitude: number;
        unit: string;
    };
    lineSpacing?: number; // percentage
    spaceAbove?: { magnitude: number; unit: string };
    spaceBelow?: { magnitude: number; unit: string };
    direction?: "LEFT_TO_RIGHT" | "RIGHT_TO_LEFT";
}

export interface Paragraph {
    elements: ParagraphElement[];
    paragraphStyle: ParagraphStyle;
    bullet?: {
        listId: string;
        nestingLevel?: number;
        textStyle?: TextStyle;
    };
}

export interface TableCellStyle {
    rowSpan?: number;
    columnSpan?: number;
    backgroundColor?: Color;
    paddingTop?: { magnitude: number; unit: string };
    paddingBottom?: { magnitude: number; unit: string };
    paddingLeft?: { magnitude: number; unit: string };
    paddingRight?: { magnitude: number; unit: string };
    borderTop?: { color?: Color; width?: { magnitude: number; unit: string }; dashStyle?: string };
    borderBottom?: { color?: Color; width?: { magnitude: number; unit: string }; dashStyle?: string };
    borderLeft?: { color?: Color; width?: { magnitude: number; unit: string }; dashStyle?: string };
    borderRight?: { color?: Color; width?: { magnitude: number; unit: string }; dashStyle?: string };
}

export interface TableCell {
    startIndex: number;
    endIndex: number;
    content: StructuralElement[];
    tableCellStyle?: TableCellStyle;
}

export interface TableRow {
    startIndex: number;
    endIndex: number;
    tableCells: TableCell[];
    tableRowStyle?: {
        minRowHeight?: { magnitude: number; unit: string };
    };
}

export interface Table {
    rows: number;
    columns: number;
    tableRows: TableRow[];
    tableStyle?: {
        tableColumnProperties?: { widthType: string; width: { magnitude: number; unit: string } }[];
    };
}

export interface SectionBreak {
    sectionStyle?: {
        columnSeparatorStyle?: string;
        contentDirection?: string;
        sectionType?: string;
        marginTop?: { magnitude: number; unit: string };
        marginBottom?: { magnitude: number; unit: string };
        marginLeft?: { magnitude: number; unit: string };
        marginRight?: { magnitude: number; unit: string };
    };
}

export interface RichLinkProperties {
    title?: string;
    uri?: string;
    mimeType?: string;
}

export interface RichLink {
    richLinkId: string;
    richLinkProperties?: RichLinkProperties;
    textStyle?: TextStyle;
}

export interface StructuralElement {
    startIndex: number;
    endIndex: number;
    paragraph?: Paragraph;
    sectionBreak?: SectionBreak;
    table?: Table;
    richLink?: RichLink;
}

export interface InlineObjectProperties {
    embeddedObject?: {
        imageProperties?: {
            contentUri?: string;
            sourceUri?: string;
        };
        size?: Size;
    };
}

export interface InlineObject {
    objectId: string;
    inlineObjectProperties?: InlineObjectProperties;
}

export interface ListProperties {
    nestingLevels?: {
        bulletAlignment?: string;
        glyphType?: string;
        glyphFormat?: string;
        indentFirstLine?: { magnitude: number; unit: string };
        indentStart?: { magnitude: number; unit: string };
        textStyle?: TextStyle;
        startNumber?: number;
    }[];
}

export interface List {
    listId: string;
    listProperties?: ListProperties;
}

export interface GoogleDocsDocument {
    title: string;
    body: {
        content: StructuralElement[];
    };
    documentStyle?: {
        pageSize?: Size;
        marginTop?: { magnitude: number; unit: string };
        marginBottom?: { magnitude: number; unit: string };
        marginLeft?: { magnitude: number; unit: string };
        marginRight?: { magnitude: number; unit: string };
    };
    inlineObjects?: { [key: string]: InlineObject };
    lists?: { [key: string]: List };
}

// Comment Schema
export interface Comment {
    id: string;
    author: string;
    text: string;
    suggestion?: string;
    quote: string;
    occurrence: number;
    timestamp: string;
    type: 'improvement' | 'typo' | 'praise' | 'other';
}

export interface CommentList {
    comments: Comment[];
}
