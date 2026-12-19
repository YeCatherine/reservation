import { alpha, ThemeOptions } from '@mui/material/styles';
import { red } from '@mui/material/colors';
import { PaletteMode } from '@mui/material';
import { color as p } from '@forma/tokens/primitive';
import { colors as formaColors } from '@forma/tokens/semantic';

declare module '@mui/material/styles/createPalette' {
  interface ColorRange {
    50: string;
    100: string;
    200: string;
    300: string;
    400: string;
    500: string;
    600: string;
    700: string;
    800: string;
    900: string;
  }

  interface PaletteColor extends ColorRange {}
}

/**
 * The brand ramp is Forma's cobalt, the reservation accent on web and native
 * alike. Semantic roles (primary, text, background) come from Forma's
 * reservation theme below; this ramp is for the component tints.
 */
export const brand = {
  '50': p.cobalt[50],
  '100': p.cobalt[100],
  '200': p.cobalt[200],
  '300': p.cobalt[300],
  '400': p.cobalt[400],
  '500': p.cobalt[500],
  '600': p.cobalt[600],
  '700': p.cobalt[700],
  '800': p.cobalt[800],
  '900': p.cobalt[900],
};

export const secondary = {
  '50': '#E0F5F1',
  '100': '#C2E9DF',
  '200': '#A3DCCC',
  '300': '#83CEB9',
  '400': '#64C1A6',
  '500': '#45B493',
  '600': '#36A685',
  '700': '#2C9374',
  '800': '#238163',
  '900': '#1A6F52',
  '1000': '#0F5D41',
};

/** Forma's slate neutrals (500 kept as a light border tone, as before). */
export const gray = {
  '50': p.neutral[50],
  '100': p.neutral[100],
  '200': p.neutral[200],
  '300': p.neutral[300],
  '400': p.neutral[400],
  '500': p.neutral[200],
  '600': p.neutral[600],
  '700': p.neutral[700],
  '800': p.neutral[800],
  '900': p.neutral[900],
};

export const reserved = {
  '50': '#ECE0F5',
  '100': '#D9C1EA',
  '200': '#B392D6',
  '300': '#8C63C2',
  '400': '#6634AE',
  '500': '#220B40', // Main color
  '600': '#1D0938',
  '700': '#17072F',
  '800': '#120526',
  '900': '#0C031C',
};

/** Forma's reservation theme for a mode: the single source of the brand's roles. */
export const formaRoles = (mode: PaletteMode) => formaColors.reservation[mode];

const getDesignTokens = (mode: PaletteMode) => ({
  palette: {
    mode,
    primary: {
      light: formaRoles(mode).accentSubtle,
      main: formaRoles(mode).accent,
      dark: formaRoles(mode).accentHover,
      contrastText: formaRoles(mode).textOnAccent,
    },
    secondary: {
      light: secondary[50],
      main: secondary[500],
      dark: secondary[800],
      ...(mode === 'dark' && {
        // Busy calendar days: white day numbers need 4.5:1 on this.
        light: secondary[900],
        main: secondary[500],
        dark: secondary[900],
      }),
    },
    reserved: {
      light: reserved[100],
      main: reserved[500],
      dark: reserved[800],
      ...(mode === 'dark' && {
        light: reserved[200],
        main: reserved[500],
        dark: reserved[900],
      }),
    },
    warning: {
      main: '#F7B538',
      dark: '#F79F00',
      ...(mode === 'dark' && { main: '#F7B538', dark: '#F79F00' }),
    },
    // Error text (the hold countdown) must reach 4.5:1 on the page.
    error: {
      light: red[50],
      main: red[800],
      dark: red[900],
      ...(mode === 'dark' && {
        light: '#D32F2F',
        main: red[200],
        dark: '#B22A2A',
      }),
    },
    grey: {
      50: gray[50],
      100: gray[100],
      200: gray[200],
      300: gray[300],
      400: gray[400],
      500: gray[500],
      600: gray[600],
      700: gray[700],
      800: gray[800],
      900: gray[900],
    },
    divider: mode === 'dark' ? alpha(gray[600], 0.3) : alpha(gray[300], 0.5),
    background: {
      default: formaRoles(mode).surface,
      paper: formaRoles(mode).canvas,
    },
    text: {
      primary: formaRoles(mode).text,
      secondary: formaRoles(mode).textMuted,
    },
    action: {
      selected: `${alpha(brand[200], 0.2)}`,
      ...(mode === 'dark' && {
        selected: alpha(brand[800], 0.2),
      }),
    },
  },
  typography: {
    // "sans-serif" in quotes named a font that does not exist, so browsers
    // without Inter fell back to Times.
    fontFamily: [
      '"Inter Variable"',
      'Inter',
      'system-ui',
      '-apple-system',
      '"Segoe UI"',
      'Roboto',
      'Helvetica',
      'Arial',
      'sans-serif',
    ].join(','),
    h1: {
      fontSize: 60,
      fontWeight: 600,
      lineHeight: 78 / 70,
      letterSpacing: -0.2,
    },
    h2: {
      fontSize: 48,
      fontWeight: 600,
      lineHeight: 1.2,
    },
    h3: {
      fontSize: 42,
      lineHeight: 1.2,
    },
    h4: {
      fontSize: 36,
      fontWeight: 500,
      lineHeight: 1.5,
    },
    h5: {
      fontSize: 20,
      fontWeight: 600,
    },
    h6: {
      fontSize: 18,
    },
    subtitle1: {
      fontSize: 18,
    },
    subtitle2: {
      fontSize: 16,
    },
    body1: {
      fontWeight: 400,
      fontSize: 15,
    },
    body2: {
      fontWeight: 400,
      fontSize: 16,
    },
    caption: {
      fontWeight: 400,
      fontSize: 12,
    },
  },
});

export default function getLPTheme(mode: PaletteMode): ThemeOptions {
  return {
    ...getDesignTokens(mode),
    components: {
      MuiAccordion: {
        defaultProps: {
          elevation: 0,
          disableGutters: true,
        },
        styleOverrides: {
          root: ({ theme }) => ({
            padding: 8,
            overflow: 'clip',
            backgroundColor: '#fff',
            border: '1px solid',
            borderColor: gray[100],
            ':before': {
              backgroundColor: 'transparent',
            },
            '&:first-of-type': {
              borderTopLeftRadius: 10,
              borderTopRightRadius: 10,
            },
            '&:last-of-type': {
              borderBottomLeftRadius: 10,
              borderBottomRightRadius: 10,
            },
            ...(theme.palette.mode === 'dark' && {
              backgroundColor: reserved[900],
              borderColor: gray[800],
            }),
          }),
        },
      },
      MuiAccordionSummary: {
        styleOverrides: {
          root: ({ theme }) => ({
            border: 'none',
            borderRadius: 8,
            '&:hover': { backgroundColor: gray[100] },
            ...(theme.palette.mode === 'dark' && {
              '&:hover': { backgroundColor: reserved[700] },
            }),
          }),
        },
      },
      MuiAccordionDetails: {
        styleOverrides: {
          root: { mb: 20, border: 'none' },
        },
      },
      MuiToggleButtonGroup: {
        styleOverrides: {
          root: ({ theme }) => ({
            borderRadius: '10px',
            boxShadow: `0 4px 16px ${alpha(gray[400], 0.2)}`,
            '& .Mui-selected': {
              color: brand[500],
            },
            ...(theme.palette.mode === 'dark' && {
              '& .Mui-selected': {
                color: '#fff',
              },
              boxShadow: `0 4px 16px ${alpha(brand[700], 0.5)}`,
            }),
          }),
        },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: ({ theme }) => ({
            padding: '12px 16px',
            textTransform: 'none',
            borderRadius: '10px',
            fontWeight: 500,
            // MUI's default grey was 4.46:1 on the light Paper background.
            ...(theme.palette.mode === 'light' && { color: gray[700] }),
            ...(theme.palette.mode === 'dark' && {
              // gray[400] was 4.3:1 on raised (Paper) surfaces.
              color: gray[300],
              boxShadow: '0 4px 16px rgba(0, 0, 0, 0.5)',
              // brand[200] reached only 3.9:1 on the selected background.
              '&.Mui-selected': { color: brand[50] },
            }),
            '&.Mui-focusVisible': {
              outline: `3px solid ${theme.palette.mode === 'dark' ? brand[200] : brand[500]}`,
              outlineOffset: '2px',
            },
          }),
        },
      },
      MuiButtonBase: {
        defaultProps: {
          disableTouchRipple: true,
          disableRipple: true,
        },
        styleOverrides: {
          root: {
            boxSizing: 'border-box',
            transition: 'all 100ms ease-in',
            '&:focus-visible': {
              outline: `3px solid ${brand[500]}`,
              outlineOffset: '2px',
            },
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: ({ theme, ownerState }) => ({
            boxSizing: 'border-box',
            boxShadow: 'none',
            borderRadius: '10px',
            textTransform: 'none',
            fontSize: '1rem',
            '&:active': {
              transform: 'scale(0.98)',
            },
            ...(ownerState.size === 'small' && {
              maxHeight: '32px',
            }),
            ...(ownerState.size === 'medium' && {
              height: '40px',
            }),
            ...(ownerState.variant === 'contained' &&
              ownerState.color === 'primary' && {
                ...(theme.palette.mode === 'light' && {
                  color: brand[50],
                  background: brand[500],
                  // Every part of the gradient and the hover keep 4.5:1 with the label.
                  backgroundImage: `linear-gradient(to bottom, ${brand[500]}, ${brand[700]})`,
                  boxShadow: `inset 0 1px ${alpha(brand[300], 0.4)}`,
                  outline: `1px solid ${brand[700]}`,
                  '&:hover': {
                    background: brand[600],
                    backgroundImage: 'none',
                    boxShadow: `0 0 0 1px ${alpha(brand[300], 0.5)}`,
                  },
                }),
                ...(theme.palette.mode === 'dark' && {
                  color: reserved[50],
                  background: reserved[500],
                  backgroundImage: 'none',
                  boxShadow: 'none',
                  outline: 'none',
                  '&:hover': {
                    background: reserved[600],
                  },
                }),
              }),
            ...(ownerState.variant === 'contained' &&
              ownerState.color === 'secondary' && {
                ...(theme.palette.mode === 'light' && {
                  color: secondary[50],
                  background: secondary[500],
                  backgroundImage: `linear-gradient(to bottom, ${secondary[400]}, ${secondary[600]})`,
                  boxShadow: `inset 0 1px ${alpha(secondary[300], 0.4)}`,
                  outline: `1px solid ${secondary[700]}`,
                  '&:hover': {
                    background: secondary[400],
                    backgroundImage: 'none',
                    boxShadow: `0 0 0 1px ${alpha(secondary[300], 0.5)}`,
                  },
                }),
                ...(theme.palette.mode === 'dark' && {
                  color: reserved[50],
                  background: reserved[500],
                  backgroundImage: 'none',
                  boxShadow: 'none',
                  outline: 'none',
                  '&:hover': {
                    background: reserved[600],
                  },
                }),
              }),
            ...(ownerState.variant === 'outlined' &&
              ownerState.color === 'primary' && {
                backgroundColor: alpha(brand[300], 0.1),
                borderColor: brand[300],
                color: brand[500],
                '&:hover': {
                  backgroundColor: alpha(brand[300], 0.3),
                  borderColor: brand[200],
                  // brand[500] reached only 4.18:1 on the hover tint.
                  color: brand[700],
                },
                ...(theme.palette.mode === 'dark' && {
                  backgroundColor: alpha(brand[600], 0.1),
                  borderColor: brand[700],
                  color: brand[200],
                  '&:hover': {
                    backgroundColor: alpha(brand[600], 0.3),
                    borderColor: brand[700],
                  },
                }),
              }),
            ...(ownerState.variant === 'outlined' &&
              ownerState.color === 'secondary' && {
                backgroundColor: alpha(secondary[300], 0.1),
                borderColor: secondary[300],
                color: secondary[900],
                '&:hover': {
                  backgroundColor: alpha(secondary[300], 0.3),
                  borderColor: secondary[200],
                },
                ...(theme.palette.mode === 'dark' && {
                  backgroundColor: alpha(reserved[300], 0.1),
                  borderColor: reserved[300],
                  color: reserved[100],
                  '&:hover': {
                    backgroundColor: alpha(reserved[300], 0.2),
                    borderColor: reserved[200],
                  },
                }),
              }),
            ...(ownerState.variant === 'text' &&
              ownerState.color === 'primary' && {
                color: brand[500],
                '&:hover': {
                  backgroundColor: alpha(brand[300], 0.3),
                  borderColor: brand[200],
                },
                ...(theme.palette.mode === 'dark' && {
                  color: brand[300],
                  '&:hover': {
                    backgroundColor: alpha(brand[600], 0.3),
                    borderColor: brand[700],
                  },
                }),
              }),
            ...(ownerState.variant === 'text' &&
              ownerState.color === 'secondary' && {
                color: brand[500],
                '&:hover': {
                  backgroundColor: alpha(brand[300], 0.3),
                  borderColor: brand[200],
                },
                ...(theme.palette.mode === 'dark' && {
                  color: reserved[200],
                  '&:hover': {
                    backgroundColor: alpha(reserved[300], 0.3),
                    borderColor: reserved[200],
                  },
                }),
              }),
          }),
        },
      },
      MuiCard: {
        styleOverrides: {
          root: ({ theme, ownerState }) => ({
            backgroundColor: gray[50],
            borderRadius: 10,
            border: `1px solid ${alpha(gray[200], 0.8)}`,
            boxShadow: 'none',
            transition: 'background-color, border, 80ms ease',
            ...(ownerState.variant === 'outlined' && {
              background: `linear-gradient(to bottom, #FFF, ${gray[50]})`,
              '&:hover': {
                borderColor: brand[300],
                boxShadow: `0 0 24px ${brand[100]}`,
              },
            }),
            ...(theme.palette.mode === 'dark' && {
              backgroundColor: alpha(gray[800], 0.6),
              border: `1px solid ${alpha(gray[700], 0.3)}`,
              ...(ownerState.variant === 'outlined' && {
                background: `linear-gradient(to bottom, ${gray[900]}, ${alpha(
                  gray[800],
                  0.5
                )})`,
                '&:hover': {
                  borderColor: brand[700],
                  boxShadow: `0 0 24px ${brand[800]}`,
                },
              }),
            }),
          }),
        },
      },
      MuiChip: {
        styleOverrides: {
          root: ({ theme }) => ({
            alignSelf: 'center',
            py: 1.5,
            px: 0.5,
            background: `linear-gradient(to bottom right, ${brand[50]}, ${brand[100]})`,
            border: '1px solid',
            borderColor: `${alpha(brand[500], 0.3)}`,
            fontWeight: '600',
            '&:hover': {
              backgroundColor: brand[500],
            },
            '&:focus-visible': {
              borderColor: brand[800],
              backgroundColor: brand[200],
            },
            '& .MuiChip-label': {
              color: brand[500],
            },
            '& .MuiChip-icon': {
              color: brand[500],
            },
            ...(theme.palette.mode === 'dark' && {
              background: `linear-gradient(to bottom right, ${brand[700]}, ${brand[900]})`,
              borderColor: `${alpha(brand[500], 0.5)}`,
              '&:hover': {
                backgroundColor: brand[600],
              },
              '&:focus-visible': {
                borderColor: brand[200],
                backgroundColor: brand[600],
              },
              '& .MuiChip-label': {
                color: brand[200],
              },
              '& .MuiChip-icon': {
                color: brand[200],
              },
            }),
          }),
        },
      },
      MuiDivider: {
        styleOverrides: {
          root: ({ theme }) => ({
            borderColor: `${alpha(gray[200], 0.8)}`,
            ...(theme.palette.mode === 'dark' && {
              borderColor: `${alpha(gray[700], 0.4)}`,
            }),
          }),
        },
      },
      MuiLink: {
        defaultProps: {
          underline: 'none',
        },
        styleOverrides: {
          root: ({ theme }) => ({
            color: brand[600],
            fontWeight: 500,
            position: 'relative',
            textDecoration: 'none',
            '&::before': {
              content: '""',
              position: 'absolute',
              width: 0,
              height: '1px',
              bottom: 0,
              left: 0,
              backgroundColor: brand[200],
              opacity: 0.7,
              transition: 'width 0.3s ease, opacity 0.3s ease',
            },
            '&:hover::before': {
              width: '100%',
              opacity: 1,
            },
            ...(theme.palette.mode === 'dark' && {
              color: brand[200],
            }),
          }),
        },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: ({ theme }) => ({
            borderRadius: '99px',
            color: gray[500],
            fontWeight: 500,
            ...(theme.palette.mode === 'dark' && {
              color: gray[300],
            }),
          }),
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: ({ theme }) => ({
            backgroundImage: 'none',
            backgroundColor: gray[50],
            ...(theme.palette.mode === 'dark' && {
              backgroundColor: alpha(gray[900], 0.6),
            }),
          }),
        },
      },
      MuiSwitch: {
        styleOverrides: {
          root: ({ theme }) => ({
            boxSizing: 'border-box',
            width: 36,
            height: 24,
            padding: 0,
            transition: 'background-color 100ms ease-in',
            '&:hover': {
              '& .MuiSwitch-track': {
                backgroundColor: brand[600],
              },
            },
            '& .MuiSwitch-switchBase': {
              '&.Mui-checked': {
                transform: 'translateX(13px)',
              },
            },
            '& .MuiSwitch-track': {
              borderRadius: 50,
            },
            '& .MuiSwitch-thumb': {
              boxShadow: '0 0 2px 2px rgba(0, 0, 0, 0.2)',
              backgroundColor: '#FFF',
              width: 16,
              height: 16,
              margin: 2,
            },
            ...(theme.palette.mode === 'dark' && {
              width: 36,
              height: 24,
              padding: 0,
              transition: 'background-color 100ms ease-in',
              '&:hover': {
                '& .MuiSwitch-track': {
                  backgroundColor: brand[600],
                },
              },
              '& .MuiSwitch-switchBase': {
                '&.Mui-checked': {
                  transform: 'translateX(13px)',
                },
              },
              '& .MuiSwitch-thumb': {
                boxShadow: '0 0 2px 2px rgba(0, 0, 0, 0.2)',
                backgroundColor: '#FFF',
                width: 16,
                height: 16,
                margin: 2,
              },
            }),
          }),
          switchBase: {
            height: 24,
            width: 24,
            padding: 0,
            color: '#fff',
            '&.Mui-checked + .MuiSwitch-track': {
              opacity: 1,
            },
          },
        },
      },
    },
  };
}
