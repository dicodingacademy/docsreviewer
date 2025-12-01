import type { GoogleDocsDocument } from "~/types/docs";

export const mockDoc: GoogleDocsDocument = {
    title: "Project Proposal: NextGen Docs",
    body: {
        content: [
            {
                startIndex: 1,
                endIndex: 30,
                paragraph: {
                    elements: [
                        {
                            startIndex: 1,
                            endIndex: 30,
                            textRun: {
                                content: "Project Proposal: NextGen Docs\n",
                                textStyle: {
                                    bold: true,
                                    fontSize: { magnitude: 26, unit: "PT" },
                                    weightedFontFamily: { fontFamily: "Arial", weight: 700 },
                                },
                            },
                        },
                    ],
                    paragraphStyle: {
                        namedStyleType: "TITLE",
                        alignment: "CENTER",
                    },
                },
            },
            {
                startIndex: 30,
                endIndex: 31,
                paragraph: {
                    elements: [
                        {
                            startIndex: 30,
                            endIndex: 31,
                            textRun: {
                                content: "\n",
                            },
                        },
                    ],
                    paragraphStyle: {
                        namedStyleType: "NORMAL_TEXT",
                    },
                },
            },
            {
                startIndex: 31,
                endIndex: 50,
                paragraph: {
                    elements: [
                        {
                            startIndex: 31,
                            endIndex: 50,
                            textRun: {
                                content: "1. Executive Summary\n",
                                textStyle: {
                                    bold: true,
                                    fontSize: { magnitude: 16, unit: "PT" },
                                },
                            },
                        },
                    ],
                    paragraphStyle: {
                        namedStyleType: "HEADING_1",
                    },
                },
            },
            {
                startIndex: 50,
                endIndex: 250,
                paragraph: {
                    elements: [
                        {
                            startIndex: 50,
                            endIndex: 100,
                            textRun: {
                                content: "This document outlines the proposal for the ",
                            },
                        },
                        {
                            startIndex: 100,
                            endIndex: 120,
                            textRun: {
                                content: "NextGen Docs",
                                textStyle: {
                                    italic: true,
                                    foregroundColor: { color: { rgbColor: { red: 0, green: 0, blue: 1 } } },
                                },
                            },
                        },
                        {
                            startIndex: 120,
                            endIndex: 250,
                            textRun: {
                                content: " project. The goal is to create a seamless editing experience that leverages AI for real-time feedback.\n",
                            },
                        },
                    ],
                    paragraphStyle: {
                        namedStyleType: "NORMAL_TEXT",
                        alignment: "JUSTIFIED",
                    },
                },
            },
            {
                startIndex: 251,
                endIndex: 270,
                paragraph: {
                    elements: [
                        {
                            startIndex: 251,
                            endIndex: 270,
                            textRun: {
                                content: "2. Key Features\n",
                                textStyle: {
                                    bold: true,
                                    fontSize: { magnitude: 14, unit: "PT" },
                                },
                            },
                        },
                    ],
                    paragraphStyle: {
                        namedStyleType: "HEADING_2",
                    },
                },
            },
            {
                startIndex: 270,
                endIndex: 300,
                paragraph: {
                    elements: [
                        {
                            startIndex: 270,
                            endIndex: 300,
                            textRun: {
                                content: "Real-time Collaboration\n",
                            },
                        },
                    ],
                    paragraphStyle: {
                        namedStyleType: "NORMAL_TEXT",
                    },
                    bullet: {
                        listId: "list-1",
                        nestingLevel: 0,
                    },
                },
            },
            {
                startIndex: 300,
                endIndex: 330,
                paragraph: {
                    elements: [
                        {
                            startIndex: 300,
                            endIndex: 330,
                            textRun: {
                                content: "AI-Powered Suggestions\n",
                            },
                        },
                    ],
                    paragraphStyle: {
                        namedStyleType: "NORMAL_TEXT",
                    },
                    bullet: {
                        listId: "list-1",
                        nestingLevel: 0,
                    },
                },
            },
            {
                startIndex: 330,
                endIndex: 360,
                paragraph: {
                    elements: [
                        {
                            startIndex: 330,
                            endIndex: 360,
                            textRun: {
                                content: "Advanced Formatting\n",
                            },
                        },
                    ],
                    paragraphStyle: {
                        namedStyleType: "NORMAL_TEXT",
                    },
                    bullet: {
                        listId: "list-1",
                        nestingLevel: 0,
                    },
                },
            },
            {
                startIndex: 360,
                endIndex: 450,
                table: {
                    rows: 2,
                    columns: 2,
                    tableRows: [
                        {
                            startIndex: 361,
                            endIndex: 400,
                            tableCells: [
                                {
                                    startIndex: 362,
                                    endIndex: 380,
                                    content: [
                                        {
                                            startIndex: 363,
                                            endIndex: 379,
                                            paragraph: {
                                                elements: [
                                                    {
                                                        startIndex: 363,
                                                        endIndex: 379,
                                                        textRun: {
                                                            content: "Feature Name\n",
                                                            textStyle: { bold: true },
                                                        },
                                                    },
                                                ],
                                                paragraphStyle: { namedStyleType: "NORMAL_TEXT" },
                                            },
                                        },
                                    ],
                                },
                                {
                                    startIndex: 381,
                                    endIndex: 399,
                                    content: [
                                        {
                                            startIndex: 382,
                                            endIndex: 398,
                                            paragraph: {
                                                elements: [
                                                    {
                                                        startIndex: 382,
                                                        endIndex: 398,
                                                        textRun: {
                                                            content: "Status\n",
                                                            textStyle: { bold: true },
                                                        },
                                                    },
                                                ],
                                                paragraphStyle: { namedStyleType: "NORMAL_TEXT" },
                                            },
                                        },
                                    ],
                                },
                            ],
                        },
                        {
                            startIndex: 401,
                            endIndex: 449,
                            tableCells: [
                                {
                                    startIndex: 402,
                                    endIndex: 425,
                                    content: [
                                        {
                                            startIndex: 403,
                                            endIndex: 424,
                                            paragraph: {
                                                elements: [
                                                    {
                                                        startIndex: 403,
                                                        endIndex: 424,
                                                        textRun: {
                                                            content: "Auto-Injection\n",
                                                        },
                                                    },
                                                ],
                                                paragraphStyle: { namedStyleType: "NORMAL_TEXT" },
                                            },
                                        },
                                    ],
                                },
                                {
                                    startIndex: 426,
                                    endIndex: 448,
                                    content: [
                                        {
                                            startIndex: 427,
                                            endIndex: 447,
                                            paragraph: {
                                                elements: [
                                                    {
                                                        startIndex: 427,
                                                        endIndex: 447,
                                                        textRun: {
                                                            content: "In Progress\n",
                                                            textStyle: { italic: true, foregroundColor: { color: { rgbColor: { red: 0.8, green: 0.5, blue: 0 } } } },
                                                        },
                                                    },
                                                ],
                                                paragraphStyle: { namedStyleType: "NORMAL_TEXT" },
                                            },
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
            },
        ],
    },
};
