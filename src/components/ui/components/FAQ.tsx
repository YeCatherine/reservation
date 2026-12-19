import * as React from 'react';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';

import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { mockApiEnabled } from '../../../mock/enabled';

export default function FAQ() {
  const [expanded, setExpanded] = React.useState<string | false>(false);

  const handleChange =
    (panel: string) => (_event: React.SyntheticEvent, isExpanded: boolean) => {
      setExpanded(isExpanded ? panel : false);
    };

  return (
    <Container
      id="faq"
      sx={{
        pt: { xs: 1, sm: 1 },
        pb: { xs: 2, sm: 2 },
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: { xs: 1, sm: 2 },
      }}
    >
      <Typography
        component="h3"
        variant="h4"
        color="text.secondary"
        sx={{
          width: { xs: '100%', md: '60%' },
          textAlign: { xs: 'center' },
        }}
      >
        Frequently asked questions
      </Typography>
      <Box sx={{ width: '100%' }}>
        {/* Demo accounts exist only in the mock API's seed data. */}
        {mockApiEnabled && (
          <Accordion
            expanded={expanded === 'panel1'}
            onChange={handleChange('panel1')}
          >
            <AccordionSummary
              expandIcon={<ExpandMoreIcon />}
              aria-controls="panel1d-content"
              id="panel1d-header"
            >
              <Typography component="h3" variant="subtitle2">
                How to authorize ?
              </Typography>
            </AccordionSummary>
            <AccordionDetails>
              <Typography
                variant="body2"
                gutterBottom
                sx={{ maxWidth: { sm: '100%', md: '70%' } }}
              >
                You can use username <strong>`client1`</strong> and password{' '}
                <strong>`client1`</strong> to authorize as client or you can use
                username <strong>`provider1`</strong> and password{' '}
                <strong>`provider1`</strong> to authorize as provider
              </Typography>
            </AccordionDetails>
          </Accordion>
        )}
        <Accordion
          expanded={expanded === 'panel2'}
          onChange={handleChange('panel2')}
        >
          <AccordionSummary
            expandIcon={<ExpandMoreIcon />}
            aria-controls="panel2d-content"
            id="panel2d-header"
          >
            <Typography component="h3" variant="subtitle2">
              What Solutions were used in this project?
            </Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Typography
              variant="body2"
              gutterBottom
              sx={{ maxWidth: { sm: '100%', md: '70%' } }}
            >
              1. React, Typescript, MUI, Vite. 2. MirageJS for mocking API. 3.
              Dayjs for date manipulations. 4.Playwright for testing
            </Typography>
          </AccordionDetails>
        </Accordion>
      </Box>
    </Container>
  );
}
